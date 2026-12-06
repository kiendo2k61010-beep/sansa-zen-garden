import type { Server } from 'socket.io';
import { INTERACTION_POINTS, type Player } from '../shared/world.ts';

const duration = 4000;
interface Turn {
  visitors: string[];
  timer?: ReturnType<typeof setTimeout>;
}
export function incenseQueue(io: Server, playerInRoom: (key: string, id: string) => Player | undefined) {
  const queues = new Map<string, Turn>();
  function eligible(player: Player | undefined) {
    const altar = INTERACTION_POINTS.altar;
    return (
      !!player &&
      !player.seatId &&
      !['bow', 'pray'].includes(player.action) &&
      Math.hypot(player.x - altar.x, player.z - altar.z) <= altar.radius
    );
  }
  function positions(turn: Turn) {
    turn.visitors.forEach((id, i) => io.to(id).emit('incense:position', { position: i + 1 }));
  }
  function next(key: string, turn: Turn) {
    while (turn.visitors.length) {
      const id = turn.visitors[0];
      const player = playerInRoom(key, id);
      if (!player || !eligible(player)) {
        turn.visitors.shift();
        io.to(id).emit('incense:position', { position: 0 });
        continue;
      }
      const at = Date.now();
      player.action = 'incense';
      player.actionAt = at;
      positions(turn);
      io.to(id).emit('incense:turn', { at, duration });
      io.to(key).emit('incense:offer', { playerId: id, at, duration, x: player.x, z: player.z });
      turn.timer = setTimeout(() => {
        const offering = playerInRoom(key, id);
        if (turn.visitors[0] === id && offering?.action === 'incense' && eligible(offering))
          io.to(key).emit('incense:placed', { at: Date.now(), playerId: id });
        cancel(key, id);
      }, duration);
      turn.timer.unref();
      return;
    }
    queues.delete(key);
  }
  function cancel(key: string, id: string) {
    const turn = queues.get(key);
    if (!turn) return;
    const index = turn.visitors.indexOf(id);
    if (index < 0) return;
    turn.visitors.splice(index, 1);
    io.to(id).emit('incense:position', { position: 0 });
    if (index > 0) {
      positions(turn);
      return;
    }
    clearTimeout(turn.timer);
    const player = playerInRoom(key, id);
    if (player?.action === 'incense') {
      player.action = 'idle';
      player.actionAt = Date.now();
    }
    next(key, turn);
  }
  return {
    cancel,
    enqueue(key: string, id: string) {
      if (!eligible(playerInRoom(key, id))) return false;
      const turn = queues.get(key) ?? { visitors: [] };
      if (!turn.visitors.includes(id)) turn.visitors.push(id);
      if (!queues.has(key)) {
        queues.set(key, turn);
        next(key, turn);
      } else positions(turn);
      return true;
    },
    close() {
      for (const turn of queues.values()) clearTimeout(turn.timer);
      queues.clear();
    },
  };
}
