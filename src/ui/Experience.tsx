import { tr } from '../i18n';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Flower2,
  Check,
  Eye,
  EyeOff,
  Footprints,
  Hand,
  LockKeyhole,
  Map,
  MessageCircle,
  Send,
  ShieldOff,
  Users,
  X,
} from 'lucide-react';
import type { TempleEngine } from '../scene/engine';
import { getState, setState, toast, useGame } from '../state';
import { LANDMARKS, parseRoom, type AvatarStyle } from '../../shared/world';
import { t } from '../i18n';
import { landmarkName } from '../landmarkLabels';

export function Onboarding({ engine }: { engine: TempleEngine | null }) {
  const game = useGame();
  const [name, setName] = useState(game.name),
    [avatar, setAvatar] = useState<AvatarStyle>(game.avatar);
  const [mode, setMode] = useState<'enter' | 'create' | 'invite'>('enter'),
    [link, setLink] = useState('');
  const [privacy, setPrivacy] = useState<'private' | 'public'>('private'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const enter = async () => {
    if (!engine || !name.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await engine.updateIdentity(name.trim().slice(0, 24), game.color, avatar);
      let ok = false;
      if (mode === 'create') ok = await engine.createRoom(privacy);
      else if (mode === 'invite') {
        const url = new URL(link, location.href);
        if (!url.searchParams.has('room')) throw Error(tr('Dán liên kết mời có tên phòng.'));
        ok = await engine.enter(parseRoom(url.searchParams));
      } else ok = await engine.enter();
      if (!ok) setError(getState().toast || tr('Chưa kết nối được máy chủ. Vui lòng thử lại.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Liên kết chưa hợp lệ.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="onboarding" aria-label={tr('Vào SANSA Zen Garden')}>
      <div className="onboarding-card">
        <span className="tiny-overline">
          {t('THIỀN VIỆN AN NHIÊN', 'AN NHIÊN MOUNTAIN TEMPLE', '안니엔 산사')}
        </span>
        <h1>
          SANSA <span>ZEN GARDEN</span>
        </h1>
        <p className="onboard-subtitle">
          {t(
            'Theo lối đá lên sân chùa.',
            'Follow the stone path into the temple.',
            '돌길을 따라 산사로 들어가요.',
          )}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void enter();
          }}
        >
          <label>
            {tr('Tên hiển thị')}
            <input
              autoComplete="nickname"
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <fieldset className="avatar-picker">
            <legend>{tr('Người bạn đồng hành')}</legend>
            {(
              [
                ['dck', 'DCK', tr('Áo đất · tĩnh tại')],
                ['lotus', 'Liên', tr('Áo sen · nhẹ nhàng')],
                ['sage', 'Trúc', tr('Áo rêu · thanh bình')],
              ] as const
            ).map(([id, title, desc]) => (
              <button
                type="button"
                key={id}
                aria-pressed={avatar === id}
                className={`avatar-option ${avatar === id ? 'selected' : ''}`}
                onClick={() => {
                  setAvatar(id);
                  void engine?.updateIdentity(name, game.color, id);
                }}
              >
                <span className={`avatar-portrait portrait-${id}`}>
                  <i />
                  <b />
                </span>
                <strong>{title}</strong>
                <small>{desc}</small>
                {avatar === id && <Check size={13} />}
              </button>
            ))}
          </fieldset>
          <div className="entry-tabs" role="group" aria-label={tr('Cách tham gia')}>
            <button type="button" aria-pressed={mode === 'enter'} onClick={() => setMode('enter')}>
              {tr('Vào chùa')}
            </button>
            <button type="button" aria-pressed={mode === 'create'} onClick={() => setMode('create')}>
              {tr('Tạo phòng')}
            </button>
            <button type="button" aria-pressed={mode === 'invite'} onClick={() => setMode('invite')}>
              {tr('Cùng bạn bè')}
            </button>
          </div>
          {mode === 'create' && (
            <label>
              {tr('Quyền vào phòng')}
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as typeof privacy)}>
                <option value="private">{tr('Riêng tư — chỉ người có link mời')}</option>
                <option value="public">{tr('Công khai — xuất hiện trong danh sách')}</option>
              </select>
            </label>
          )}
          {mode === 'invite' && (
            <label>
              {tr('Liên kết mời')}
              <input
                type="text"
                placeholder={tr('Dán link bạn bè gửi cho bạn')}
                value={link}
                onChange={(e) => setLink(e.target.value)}
                required
              />
            </label>
          )}
          {mode === 'enter' && (
            <div className="entry-room">
              <span className="status-dot live" />
              {game.room.invite ? <LockKeyhole size={14} /> : <Users size={14} />} {tr('Phòng')}{' '}
              {game.room.room}
            </div>
          )}
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary enter-button" disabled={busy || !game.ready || !name.trim()}>
            {busy
              ? tr('Đang vào phòng…')
              : mode === 'create'
                ? tr('Tạo phòng và bước vào')
                : tr('Bước vào sân chùa')}
            <ArrowUpRight size={18} />
          </button>
        </form>
        <small className="entry-note">{tr('Không cần tài khoản · Âm thanh thiên nhiên khi vào chùa')}</small>
      </div>
    </section>
  );
}

export function Social({ engine }: { engine: TempleEngine | null }) {
  const game = useGame(),
    [text, setText] = useState(''),
    [sending, setSending] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const messages = game.messages.filter((m) => !game.blockedIds.includes(m.playerId));
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [game.messages.length, game.chatOpen]);
  const send = async () => {
    if (!text.trim() || !engine || sending) return;
    setSending(true);
    const ack = await engine.network.sendChat(text.trim());
    setSending(false);
    if (ack.ok) setText('');
    else toast(ack.error || tr('Tin nhắn chưa gửi được.'));
  };
  return (
    <>
      <div className="social-tools">
        {game.room.visibility === 'private' && (
          <button
            className={game.chatOpen ? 'selected' : ''}
            aria-label={tr('Trò chuyện')}
            onClick={() => setState({ chatOpen: !game.chatOpen })}
          >
            <MessageCircle size={19} />
            <span>{tr('Trò chuyện')}</span>
          </button>
        )}
        <button
          aria-label={t('Sổ thực hành', 'Practice journal', '수행 일지')}
          onClick={() => setState({ panel: game.panel === 'practice' ? null : 'practice' })}
        >
          <BookOpen size={18} />
          <span>{t('Thực hành', 'Practice', '수행')}</span>
        </button>
        <button
          aria-label={t('Sổ lưu bút', 'Garden book', '방명록')}
          onClick={() => setState({ panel: game.panel === 'records' ? null : 'records', recordSlot: null })}
        >
          <Flower2 size={18} />
          <span>{t('Lưu bút', 'Garden book', '방명록')}</span>
        </button>
        <button
          aria-label={tr('Người đang có mặt')}
          onClick={() => setState({ panel: game.panel === 'people' ? null : 'people' })}
        >
          <Users size={19} />
          <span>
            {game.online} {tr('hiện diện')}
          </span>
        </button>
        <button
          aria-label={tr('Túi hành trang')}
          onClick={() => setState({ panel: game.panel === 'inventory' ? null : 'inventory' })}
        >
          <Footprints size={18} />
          <span>{tr('Hành trang')}</span>
        </button>
        <button aria-label={tr('Vẫy tay')} onClick={() => void engine?.emote('wave')}>
          <Hand size={19} />
          <span>{tr('Vẫy tay')}</span>
        </button>
      </div>
      {game.room.visibility === 'private' && game.chatOpen && (
        <section className="chat-box" aria-label={tr('Trò chuyện trong phòng')}>
          <header>
            <strong>{tr('Chuyện bên hiên')}</strong>
            <button aria-label={tr('Đóng trò chuyện')} onClick={() => setState({ chatOpen: false })}>
              <X size={16} />
            </button>
          </header>
          <label className="chat-toggle">
            <input
              type="checkbox"
              checked={game.chatEnabled}
              onChange={(e) => setState({ chatEnabled: e.target.checked })}
            />
            {tr('Nhận tin nhắn trong phòng')}
          </label>
          {game.chatEnabled ? (
            <>
              <div className="chat-messages" role="log" aria-live="polite">
                {!messages.length && (
                  <p className="chat-empty">{tr('Một lời chào nhẹ cũng đủ làm ngày ấm hơn.')}</p>
                )}
                {messages.map((m) => (
                  <p key={m.id} className={m.playerId === game.selfId ? 'own' : ''}>
                    <strong>{m.name}</strong>
                    <span>{m.text}</span>
                  </p>
                ))}
                <div ref={end} />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <input
                  aria-label={tr('Tin nhắn')}
                  maxLength={200}
                  placeholder={tr('Gửi một lời an lành…')}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <button
                  aria-label={tr('Gửi tin nhắn')}
                  disabled={sending || !text.trim() || game.status !== 'online'}
                >
                  <Send size={17} />
                </button>
              </form>
            </>
          ) : (
            <p className="chat-empty">{tr('Chat đã tắt trên thiết bị này.')}</p>
          )}
        </section>
      )}
    </>
  );
}

export function PeoplePanel({ engine }: { engine: TempleEngine | null }) {
  const game = useGame();
  const toggle = (key: 'blockedIds' | 'hiddenIds', id: string) =>
    setState({ [key]: game[key].includes(id) ? game[key].filter((p) => p !== id) : [...game[key], id] });
  return (
    <>
      <div className="panel-heading">
        <span className="tiny-overline">{tr('CÙNG HIỆN DIỆN')}</span>
        <h2>
          {game.online} {tr('người ở đây')}
        </h2>
        <p>
          {tr('Cùng phòng')} {game.room.room}
          {tr('. Ẩn và chặn chỉ áp dụng với bạn trong phiên này.')}
        </p>
      </div>
      <div className="people-list">
        {game.players.map((p) => (
          <div className="person-row" key={p.id}>
            <i style={{ background: p.color }} />
            <span>
              <strong>
                {p.name}
                {p.id === game.selfId ? tr(' (bạn)') : ''}
              </strong>
              <small>
                {
                  {
                    idle: tr('Đang ngắm cảnh'),
                    walk: tr('Đang dạo bước'),
                    run: tr('Đang chạy'),
                    sit: tr('Đang ngồi thiền'),
                    greet: tr('Chắp tay'),
                    bow: tr('Đang lễ Phật'),
                    pray: tr('Đang cầu nguyện'),
                    wave: tr('Đang vẫy tay'),
                    rest: t('Thiền đứng', 'Standing meditation', '서서 명상'),
                    moktak: t('Thỉnh mõ', 'Playing moktak', '목탁 치는 중'),
                    incense: t('Dâng hương', 'Offering incense', '향 올리는 중'),
                    'dance-sway': t('Đang múa', 'Dancing', '춤추는 중'),
                    'dance-step': t('Đang bước theo nhạc', 'Dancing to the music', '음악에 맞춰 춤추는 중'),
                  }[p.action]
                }
              </small>
            </span>
            {p.id !== game.selfId && (
              <>
                <button
                  aria-label={tr('Chào {0}', p.name)}
                  title={tr('Chắp tay chào mọi người')}
                  onClick={() => void engine?.greet()}
                >
                  <Hand size={17} />
                </button>
                <button
                  aria-label={`${game.hiddenIds.includes(p.id) ? 'Hiện' : 'Ẩn'} ${p.name}`}
                  onClick={() => toggle('hiddenIds', p.id)}
                >
                  {game.hiddenIds.includes(p.id) ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
                <button
                  className={game.blockedIds.includes(p.id) ? 'selected' : ''}
                  aria-label={`${game.blockedIds.includes(p.id) ? 'Bỏ chặn' : 'Chặn'} ${p.name}`}
                  onClick={() => toggle('blockedIds', p.id)}
                >
                  <ShieldOff size={17} />
                </button>
              </>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

export function InventoryPanel({ engine }: { engine: TempleEngine | null }) {
  const game = useGame();
  return (
    <>
      <div className="panel-heading">
        <span className="tiny-overline">{tr('NHỮNG BƯỚC CHÂN NHẸ')}</span>
        <h2>{tr('Hành trang')}</h2>
        <p>
          {tr(
            'Chọn nơi để đi đến. Nhấn E cạnh chuông hoặc hồ sen để cùng thỉnh chuông, thả đèn với mọi người.',
          )}
        </p>
      </div>
      <div className="inventory-beads">
        <strong>{tr('108 hạt bồ đề')}</strong>
        <span>
          {game.beads} {tr('/ 108 hạt đã lần')}
        </span>
        <button className="text-button" onClick={() => setState({ panel: 'beads' })}>
          {tr('Mở chuỗi hạt')} <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="journey-list">
        {LANDMARKS.map((p, i) => (
          <button
            key={p.id}
            onClick={() => {
              setState({ panel: null });
              void engine?.navigate(p.x, p.z);
            }}
          >
            <span>{String(i + 1).padStart(2, '0')}</span>
            <strong>
              {landmarkName(p)}
              <small>{game.visited.includes(p.id) ? tr('Đã ghé thăm') : tr('Chưa ghé thăm')}</small>
            </strong>
            {game.visited.includes(p.id) ? <Check size={17} /> : <ArrowUpRight size={17} />}
          </button>
        ))}
      </div>
      {game.worldEvents.length > 0 && (
        <div className="room-activities" role="log" aria-label={tr('Hoạt động chung trong phòng')}>
          <strong>{tr('Khoảnh khắc cùng nhau')}</strong>
          {game.worldEvents.slice(-4).map((event) => (
            <p key={event.id}>
              {event.name} · {event.kind === 'bell' ? tr('Thỉnh chuông') : tr('Thả đèn hoa đăng')}
            </p>
          ))}
        </div>
      )}
    </>
  );
}

export { MiniMap } from './WorldMap';

export function TouchControls({ engine }: { engine: TempleEngine | null }) {
  const game = useGame(),
    [stick, setStick] = useState({ x: 0, y: 0 }),
    [running, setRunning] = useState(false);
  const pointer = useRef<number | null>(null),
    pad = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId || !pad.current) return;
    const r = pad.current.getBoundingClientRect(),
      dx = (e.clientX - r.left - r.width / 2) / 36,
      dy = (r.top + r.height / 2 - e.clientY) / 36;
    const length = Math.max(1, Math.hypot(dx, dy));
    const x = dx / length,
      y = dy / length;
    setStick({ x, y });
    engine?.controller.setMoveInput(x, y, running);
  };
  const stop = () => {
    pointer.current = null;
    setStick({ x: 0, y: 0 });
    engine?.controller.setMoveInput(0, 0);
  };
  useEffect(
    () => () => {
      engine?.controller.setMoveInput(0, 0);
    },
    [engine],
  );
  return (
    <div className="touch-controls">
      <div
        className="joystick"
        ref={pad}
        role="group"
        aria-label={tr('Cần di chuyển cảm ứng')}
        onPointerDown={(e) => {
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
      >
        <span style={{ transform: `translate(${stick.x * 29}px,${-stick.y * 29}px)` }} />
        <i>{tr('DI CHUYỂN')}</i>
      </div>
      <div className="touch-actions">
        <button
          aria-label={tr('Chạy cảm ứng')}
          aria-pressed={running}
          onClick={() => {
            setRunning(!running);
            engine?.controller.setMoveInput(stick.x, stick.y, !running);
          }}
        >
          {tr('Chạy')}
        </button>
        <button aria-label={tr('Tương tác cảm ứng')} onClick={() => void engine?.interact()}>
          {game.interaction || tr('Tương tác')}
        </button>
      </div>
    </div>
  );
}
