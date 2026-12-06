import { t, tr } from '../i18n';
import * as THREE from 'three';
import { createEnvironment, getRecordHit } from './environment';
import { daylight, type DayMode, type Phase } from './daylight';
import { recordClient } from '../records';
import { createCharacter } from './character';
import { PlayerController } from './controller';
import {
  BOW_DURATION,
  SEATS,
  INTERACTION_POINTS,
  LANDMARKS,
  groundHeight,
  type Action,
  type Player,
  type RoomSpec,
  type Snapshot,
  type AvatarStyle,
  type Quality,
  type WorldEvent,
  type WorldInteractionKind,
} from '../../shared/world';
import { TempleNetwork } from '../network';
import { TempleAudio } from '../audio';
import type { ChantMode } from '../audio';
import { getState, setState, toast, saveSetting, readSetting } from '../state';
import { ceremonyAt, ceremonyTimes, localDate, PagodaWalk, recordPractice } from '../practice';
import { incenseOfferings } from './incense';
import { PAGODA, MOONLIGHT, BAMBOO, LOTUS_LAKE } from '../../shared/village';

type Avatar = ReturnType<typeof createCharacter>;
export class TempleEngine {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.15, 220);
  renderer: THREE.WebGLRenderer;
  controller: PlayerController;
  environment: ReturnType<typeof createEnvironment>;
  audio = new TempleAudio();
  network: TempleNetwork;
  local: Avatar;
  private remotes = new Map<string, { avatar: Avatar; data: Player }>();
  private seats: Record<string, string> = {};
  private sun = new THREE.DirectionalLight();
  private skyLight = new THREE.HemisphereLight('#fff1d6', '#809476', 1.65);
  private moonSky = new THREE.Color('#323e59');
  private moonBeam = new THREE.Color('#aabce7');
  private phase?: Phase;
  private recordRevision = 0;
  private remotePosition = new THREE.Vector3();
  private seenWorldEvents = new Set<string>();
  private selfId = '';
  private action: Action = 'idle';
  private actionAt = Date.now();
  private pendingSeat: string | null = null;
  private seatId: string | null = null;
  private claiming = false;
  private interactionRevision = 0;
  private transitionBusy = false;
  private roomChange: Promise<boolean> | null = null;
  private claimFinished: Promise<void> | null = null;
  private bowLoop = false;
  private disposed = false;
  private frame = 0;
  private previous = 0;
  private elapsed = 0;
  private nextSend = 0;
  private nextUI = 0;
  private meditationTime = 0;
  private practiceStart: number | null = null;
  private meditationEnding = false;
  meditationMinutes = Math.max(0, Math.min(120, Number(readSetting('sansa-meditation-minutes', '0')) || 0));
  completionBell = readSetting('sansa-completion-bell', '1') !== '0';
  haptics = readSetting('sansa-haptics', '0') === '1';
  continueMala = readSetting('sansa-mala-continue', '1') === '1';
  reminder = readSetting('sansa-reminder', '0') === '1';
  dailyReminder = readSetting('sansa-daily-reminder', '');
  extraCeremonies = readSetting('sansa-ceremonies-ict', '');
  incensePosition = 0;
  guidedLap = false;
  private lap = new PagodaWalk(PAGODA);
  private guideAngle = 0;
  private guidedTarget: { x: number; z: number } | null = null;
  private offerings = incenseOfferings();
  tempo = Math.max(40, Math.min(112, Number(readSetting('sansa-moktak-tempo', '72')) || 72));
  autoMoktak = false;
  private nextStrike = 0;
  private pendingStrike = false;
  private nextStep = 0;
  private ceremonyTimer: ReturnType<typeof setInterval>;
  private lastReminder = '';
  private lastDailyReminder = '';
  private finishPracticeOnExit = () => {
    if (this.action === 'sit' || this.action === 'rest') this.setAction('idle');
  };
  private practiceRequested = false;
  private networkOffset = 0;
  private raycaster = new THREE.Raycaster();
  private observer: ResizeObserver;
  private marker: THREE.Mesh;
  private markerUntil = 0;
  private automaticLow = false;
  private slowFrames = 0;
  private sampleFrames = 0;
  private sampleStart = 0;
  private onInteractionKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (
      !getState().joined ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.repeat ||
      target?.isContentEditable ||
      /INPUT|TEXTAREA|SELECT/.test(target?.tagName)
    )
      return;
    if (event.code === 'Digit2') {
      event.preventDefault();
      setState({ panel: getState().panel === 'beads' ? null : 'beads' });
    } else if (
      !getState().panel &&
      (event.code === 'Digit1' ||
        (event.code === 'Space' && !target?.closest?.('button, a, [role="button"]')))
    ) {
      event.preventDefault();
      void this.primaryRitual();
    } else if (!getState().panel && event.code === 'Digit3') {
      event.preventDefault();
      void this.greet();
    } else if (!getState().panel && event.code === 'Digit5') {
      event.preventDefault();
      void this.strikeMoktak();
    } else if (event.code === 'KeyI' && this.nearIncense()) {
      event.preventDefault();
      void this.incense();
    } else if (event.code === 'KeyE' || event.code === 'KeyF') {
      event.preventDefault();
      void this.interact(event.code === 'KeyF');
    }
  };
  private onContextLost = (e: Event) => {
    e.preventDefault();
    setState({ error: 'Kết nối đồ họa bị gián đoạn. Tải lại trang để trở về sân chùa.' });
  };
  constructor(private host: HTMLElement) {
    setState({ loading: 25, loadingLabel: tr('Khởi tạo WebGL'), error: null });
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute(
      'aria-label',
      'Không gian chùa An Nhiên 3D. Di chuyển bằng WASD hoặc chạm xuống mặt đất.',
    );
    this.renderer.domElement.tabIndex = 0;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.scene.background = new THREE.Color('#d7e1cf');
    this.scene.fog = new THREE.FogExp2('#d7e1cf', 0.009);
    this.scene.add(this.skyLight);
    const sun = this.sun;
    sun.position.set(-24, 36, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -38;
    sun.shadow.camera.right = 38;
    sun.shadow.camera.top = 35;
    sun.shadow.camera.bottom = -35;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 100;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = 3;
    this.scene.add(sun, sun.target);
    const fill = new THREE.DirectionalLight('#b4d5cd', 0.8);
    fill.position.set(14, 12, -20);
    this.scene.add(fill);
    setState({ loading: 40, loadingLabel: tr('Dựng chùa và cảnh quan') });
    this.environment = createEnvironment();
    this.scene.add(this.environment.group);
    this.updateDaylight();
    setState({ loading: 70, loadingLabel: tr('Dựng nhân vật và vật liệu') });
    this.local = createCharacter(getState().name, getState().color, getState().avatar);
    this.scene.add(this.local.group);
    this.controller = new PlayerController(this.camera, this.renderer.domElement, (ndc) => this.tap(ndc));
    this.controller.enabled = false;
    window.addEventListener('keydown', this.onInteractionKey);
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.39, 48),
      new THREE.MeshBasicMaterial({
        color: '#fbf3ce',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.scene.add(this.marker);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.setQuality(getState().quality);
    this.network = new TempleNetwork(
      getState().room,
      getState().name,
      getState().color,
      {
        snapshot: (s) => this.snapshot(s),
        status: (s) => this.connection(s),
        greet: (g) => {
          if (g.id !== this.selfId && Math.hypot(g.x - this.controller.x, g.z - this.controller.z) < 13)
            toast(
              g.name +
                ' ' +
                t('chắp tay chào bạn.', 'greets you with joined palms.', '님이 합장 인사를 합니다.'),
            );
        },
        error: toast,
        chat: (message) => setState({ messages: [...getState().messages, message].slice(-100) }),
        worldEvent: (event) => this.worldEvent(event),
        presence: (event) => {
          if (event.id !== this.selfId && !getState().blockedIds.includes(event.id))
            toast(
              event.name +
                ' ' +
                (event.kind === 'join'
                  ? t('vừa đến sân chùa.', 'has arrived.', '님이 도착했습니다.')
                  : t('đã rời phòng.', 'has left.', '님이 떠났습니다.')),
            );
        },
        correction: (pose) => {
          // Rebase movement without dropping a held key or the user's destination.
          // A delayed authoritative correction must not strand an auto-walking player.
          this.controller.reconcile(pose.x, pose.z, pose.rotation);
          this.setAction(pose.action);
        },
      },
      { autoJoin: false, avatar: getState().avatar },
    );
    this.scene.add(this.offerings.group);
    this.network.socket.on('moktak', (e: { playerId: string; x: number; z: number; at: number }) => {
      if (
        !this.network.joined ||
        getState().blockedIds.includes(e.playerId) ||
        Math.abs(this.clock() - e.at) > 2000
      )
        return;
      const distance = Math.hypot(this.controller.x - e.x, this.controller.z - e.z);
      this.audio.wood(Math.max(0, 1 - distance / 24));
      if (e.playerId === this.selfId) {
        this.setAction('moktak');
        this.actionAt = Date.now();
      }
    });
    this.network.socket.on('incense:position', (e: { position: number }) => {
      this.incensePosition = e.position;
      if (!e.position && this.action === 'incense') {
        this.setAction('idle');
        this.controller.enabled = true;
      }
    });
    this.network.socket.on('incense:turn', (e: { at: number }) => {
      if (!this.network.joined) return;
      this.controller.enabled = false;
      this.controller.rotation = Math.PI;
      this.setAction('incense');
      this.actionAt = e.at - this.networkOffset;
    });
    this.network.socket.on('incense:placed', (e: { at: number }) => {
      if (this.network.joined) this.offerings.offer(e.at);
    });
    this.ceremonyTimer = setInterval(() => this.tickCeremony(), 500);
    window.addEventListener('pagehide', this.finishPracticeOnExit);
    setState({ volume: this.audio.volume, channels: { ...this.audio.channels } });
    this.network.socket.on('records:changed', this.refreshRecords);
    setState({ loading: 85, loadingLabel: tr('Chuẩn bị shader trên GPU') });
    void this.renderer
      .compileAsync(this.scene, this.camera)
      .then(() => {
        if (this.disposed) return;
        this.renderer.render(this.scene, this.camera);
        setState({ loading: 100, loadingLabel: tr('Sẵn sàng'), ready: true });
      })
      .catch(() => {
        if (!this.disposed) setState({ error: 'Chưa thể chuẩn bị đồ họa. Hãy tải lại trang.' });
      });
    this.frame = requestAnimationFrame(this.tick);
  }
  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }
  setQuality(q: Quality) {
    setState({ quality: q });
    saveSetting('an-nhien-quality', q);
    const low = q === 'low' || (q === 'auto' && (window.innerWidth < 700 || this.automaticLow));
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, low ? 1 : q === 'ultra' ? 2 : q === 'high' ? 1.65 : 1.25),
    );
    this.renderer.shadowMap.enabled = !low;
    this.environment.setQuality(low ? 'low' : q === 'high' || q === 'ultra' ? q : 'medium');
    this.resize();
  }
  setDayMode(mode: DayMode) {
    setState({ dayMode: mode });
    saveSetting('sansa-day-mode', mode);
    this.updateDaylight();
  }
  private updateDaylight() {
    const sky = this.scene.background as THREE.Color;
    const ambient = daylight(getState().dayMode, Date.now(), sky, this.sun.color);
    const distance = this.controller ? this.distance(MOONLIGHT) : Infinity;
    const moonlight = 1 - THREE.MathUtils.smoothstep(distance, MOONLIGHT.radius - 2, MOONLIGHT.radius + 8);
    sky.lerp(this.moonSky, moonlight);
    this.sun.color.lerp(this.moonBeam, moonlight);
    const power = THREE.MathUtils.lerp(ambient.power, 0.8, moonlight);
    const phase = moonlight > 0.7 ? 'night' : ambient.phase;
    (this.scene.fog as THREE.FogExp2).color.copy(sky);
    this.sun.intensity = power;
    this.skyLight.intensity = 0.65 + power / 3;
    if (this.phase !== phase) this.environment.setDayPhase(phase);
    this.phase = phase;
  }
  refreshRecords = async () => {
    const revision = ++this.recordRevision;
    if (!this.network.joined) return;
    try {
      const records = await recordClient(this.network).list();
      if (this.disposed || revision !== this.recordRevision) return;
      this.environment.setRecords(records);
      setState({ records, recordsReady: true, recordError: '' });
    } catch (error) {
      if (!this.disposed && revision === this.recordRevision)
        setState({
          recordError: error instanceof Error ? error.message : tr('Chưa tải được lời nhắn.'),
          recordsReady: false,
        });
    }
  };
  private clearRecords() {
    this.recordRevision++;
    this.environment.setRecords([]);
    setState({ records: [], recordsReady: false, recordError: '', recordSlot: null });
  }
  private connection(status: 'connecting' | 'online' | 'offline') {
    setState({ status });
    if (status !== 'online') {
      this.stopRituals();
      this.clearRecords();
      this.interactionRevision++;
      this.clearRemotes();
      this.seats = {};
      this.seenWorldEvents.clear();
      this.environment.resetInteractions();
      setState({ worldEvents: [] });
      this.environment.setOccupied(this.seatId ? { [this.seatId]: 'local' } : {});
      setState({ online: 0, players: [], selfId: '' });
      this.selfId = '';
    }
  }
  private clearRemotes() {
    this.remotes.forEach(({ avatar }) => {
      this.scene.remove(avatar.group);
      avatar.dispose();
    });
    this.remotes.clear();
  }
  private worldEvent(event: WorldEvent, silent = false) {
    if (this.seenWorldEvents.has(event.id)) return;
    this.seenWorldEvents.add(event.id);
    if (this.seenWorldEvents.size > 64)
      this.seenWorldEvents.delete(this.seenWorldEvents.values().next().value!);
    const age = Math.max(0, (Date.now() + this.networkOffset - event.at) / 1000);
    this.environment.triggerInteraction(event.kind, age);
    setState({ worldEvents: [...getState().worldEvents, event].slice(-12) });
    if (silent) return;
    if (event.kind === 'bell' && age < 2 && this.audio.channels.bell) {
      const point = INTERACTION_POINTS.bell;
      const distance = Math.hypot(this.controller.x - point.x, this.controller.z - point.z);
      this.audio.bell(Math.max(0, 1 - distance / 36));
    }
    if (!getState().blockedIds.includes(event.playerId))
      toast(
        event.name +
          ' ' +
          (event.kind === 'bell'
            ? t('vừa thỉnh chuông chùa.', 'rang the temple bell.', '님이 범종을 울렸습니다.')
            : t(
                'vừa thả một ngọn đèn trên hồ sen.',
                'floated a lantern on the pond.',
                '님이 연못에 등을 띄웠습니다.',
              )),
      );
  }
  private snapshot(s: Snapshot) {
    this.networkOffset = s.serverTime - Date.now();
    this.seats = s.seats;
    this.environment.setOccupied(s.seats);
    setState({ online: s.players.length, room: s.room, players: s.players, selfId: s.selfId });
    const self = s.players.find((p) => p.id === s.selfId);
    if (s.selfId !== this.selfId && self) {
      void this.refreshRecords();
      this.selfId = s.selfId;
      this.controller.teleport(self.x, self.z, self.rotation);
      this.seatId = self.seatId;
      this.pendingSeat = null;
      this.claiming = false;
      this.bowLoop = false;
      this.setAction(self.action);
      this.controller.enabled = !self.seatId;
      this.controller.focusMeditation(!!self.seatId);
      setState({ seated: self.seatId, pendingSeat: null, bowRunning: false });
      if (getState().joined && !this.transitionBusy) {
        const id = self.id,
          key = s.room.key;
        void this.network.worldHistory().then((ack) => {
          if (this.disposed || this.selfId !== id || getState().room.key !== key) return;
          for (const event of ack.events || []) this.worldEvent(event, true);
        });
      }
    }
    const visible = new Set(s.players.filter((p) => p.id !== s.selfId).map((p) => p.id));
    for (const [id, { avatar }] of this.remotes)
      if (!visible.has(id)) {
        this.scene.remove(avatar.group);
        avatar.dispose();
        this.remotes.delete(id);
      }
    for (const p of s.players) {
      if (p.id === s.selfId) continue;
      let existing = this.remotes.get(p.id);
      if (existing && (existing.data.color !== p.color || existing.data.avatar !== p.avatar)) {
        this.scene.remove(existing.avatar.group);
        existing.avatar.dispose();
        this.remotes.delete(p.id);
        existing = undefined;
      }
      if (existing) {
        if (existing.data.name !== p.name) existing.avatar.setName(p.name);
        existing.data = p;
      } else {
        const avatar = createCharacter(p.name, p.color, p.avatar);
        avatar.group.position.set(p.x, groundHeight(p.x, p.z), p.z);
        avatar.group.rotation.y = p.rotation;
        this.scene.add(avatar.group);
        this.remotes.set(p.id, { avatar, data: p });
      }
    }
  }
  private setAction(action: Action) {
    if (this.action === action) return;
    if (this.practiceStart !== null && action !== 'sit' && action !== 'rest') {
      const seconds = Math.max(0, Math.floor((Date.now() - this.practiceStart) / 1000));
      if (seconds) recordPractice({ sessions: 1, seconds });
      this.practiceStart = null;
    }
    if ((action === 'sit' || action === 'rest') && this.practiceStart === null) {
      this.practiceStart = Date.now();
      this.meditationTime = 0;
    }
    this.action = action;
    this.actionAt = Date.now();
    setState({ action });
  }
  private tap(ndc: THREE.Vector2) {
    if (!getState().joined) return;
    if (this.action === 'bow') {
      toast(tr('Chờ hoàn tất lượt lễ, hoặc nhấn dừng.'));
      return;
    }
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.environment.pickables, true);
    for (const hit of hits) {
      const placement = getRecordHit(hit);
      if (placement) {
        setState({ panel: 'records', recordKind: placement.kind, recordSlot: placement.slot });
        return;
      }
      let object: THREE.Object3D | null = hit.object;
      while (object && !object.userData.seatId && !object.userData.ground) object = object.parent;
      if (object?.userData.seatId) {
        void this.meditate(object.userData.seatId);
        return;
      }
      if (object?.userData.ground) {
        void this.navigate(hit.point.x, hit.point.z);
        return;
      }
    }
  }
  async navigate(x: number, z: number) {
    if (!getState().joined) return;
    if (this.action === 'bow' || this.transitionBusy) return;
    this.transitionBusy = true;
    try {
      if (!(await this.stand())) return;
      if (this.controller.setTarget(x, z)) {
        this.marker.position.set(x, groundHeight(x, z) + 0.04, z);
        this.markerUntil = this.elapsed + 3;
        this.marker.visible = true;
      } else toast(tr('Lối này có vật cản. Hãy chọn khoảng sân trống.'));
    } finally {
      this.transitionBusy = false;
    }
  }
  async fastTravel(landmark: string) {
    if (!this.network.joined || this.transitionBusy || this.action === 'bow') return false;
    this.transitionBusy = true;
    try {
      if (!(await this.stand())) return false;
      const revision = this.interactionRevision;
      this.controller.enabled = false;
      const ack = await this.network.travel(landmark);
      if (this.disposed || this.interactionRevision !== revision) return false;
      this.marker.visible = false;
      if (!ack.ok) toast(ack.error || tr('Chưa thể đến địa điểm này.'));
      return ack.ok;
    } finally {
      this.controller.enabled = getState().joined && !this.seatId;
      this.transitionBusy = false;
    }
  }
  async meditate(id?: string) {
    if (!getState().joined) return;
    setState({ started: true });
    if (this.transitionBusy || this.claiming) return;
    if (this.action === 'bow') {
      toast(tr('Hãy hoàn tất lượt lễ trước khi ngồi thiền.'));
      return;
    }
    if (this.seatId) {
      await this.stand();
      return;
    }
    const available = SEATS.filter((s) => !this.seats[s.id]).sort(
      (a, b) =>
        Math.hypot(a.x - this.controller.x, a.z - this.controller.z) -
        Math.hypot(b.x - this.controller.x, b.z - this.controller.z),
    );
    const seat = id ? SEATS.find((s) => s.id === id) : available[0];
    if (!seat || this.seats[seat.id]) {
      toast(tr('Bồ đoàn đã có người. Mời bạn chọn chỗ khác.'));
      return;
    }
    this.interactionRevision++;
    this.controller.enabled = true;
    this.pendingSeat = seat.id;
    this.setAction('idle');
    setState({ pendingSeat: seat.id });
    if (!this.controller.setTarget(seat.x, seat.z)) {
      this.pendingSeat = null;
      setState({ pendingSeat: null });
      toast(tr('Chưa tìm được đường đến bồ đoàn này.'));
    } else toast(tr('Đang bước nhẹ đến bồ đoàn…'));
  }
  private async claimSeat() {
    if (!this.pendingSeat || this.claiming) return;
    const id = this.pendingSeat,
      revision = this.interactionRevision,
      socketId = this.network.socket.id,
      roomKey = this.network.spec;
    this.claiming = true;
    this.controller.enabled = false;
    let finish!: () => void;
    this.claimFinished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    try {
      if (this.network.joined) {
        const positionAck = await this.syncInteractionPose(revision);
        if (this.disposed || revision !== this.interactionRevision || this.pendingSeat !== id) return;
        if (!positionAck.ok) {
          this.pendingSeat = null;
          setState({ pendingSeat: null });
          toast(positionAck.error || tr('Chưa đồng bộ được vị trí. Hãy thử ngồi lại.'));
          return;
        }
        // A late correction can move us away after claimSeat paused navigation.
        // Resume the same destination before asking the server for the seat.
        const destination = SEATS.find((seat) => seat.id === id)!;
        if (Math.hypot(this.controller.x - destination.x, this.controller.z - destination.z) >= 0.38) {
          this.controller.enabled = true;
          if (this.controller.setTarget(destination.x, destination.z)) return;
          this.pendingSeat = null;
          setState({ pendingSeat: null });
          toast(tr('Chưa tìm được đường đến bồ đoàn này.'));
          return;
        }
        const ack = await this.network.request('seat:claim', { seatId: id });
        if (this.disposed) return;
        if (revision !== this.interactionRevision || this.pendingSeat !== id) {
          if (
            ack.ok &&
            this.network.joined &&
            socketId === this.network.socket.id &&
            roomKey === this.network.spec
          )
            await this.network.request('seat:release');
          return;
        }
        if (!ack.ok) {
          this.pendingSeat = null;
          setState({ pendingSeat: null });
          toast(ack.error || tr('Chỗ này vừa có người ngồi.'));
          return;
        }
      }
      const seat = SEATS.find((s) => s.id === id)!;
      this.controller.teleport(seat.x, seat.z, seat.rotation);
      this.seatId = id;
      this.pendingSeat = null;
      this.controller.focusMeditation(true);
      this.setAction('sit');
      this.meditationTime = 0;
      setState({ seated: id, pendingSeat: null, meditationSeconds: 0 });
      if (!this.network.joined) this.environment.setOccupied({ [id]: 'local' });
      toast(tr('Thả lỏng đôi vai. Trở về với hơi thở.'));
    } finally {
      this.claiming = false;
      this.claimFinished = null;
      if (!this.seatId) this.controller.enabled = true;
      finish();
    }
  }
  async stand(): Promise<boolean> {
    this.stopGuide();
    this.autoMoktak = false;
    if (this.incensePosition && this.network.joined) void this.network.request('incense:cancel');
    this.interactionRevision++;
    this.pendingSeat = null;
    this.controller.target = null;
    setState({ pendingSeat: null });
    if (this.claimFinished) await this.claimFinished;
    if (this.seatId && this.network.joined) {
      const ack = await this.network.request('seat:release');
      if (!ack.ok && this.network.joined) {
        toast(ack.error || tr('Chưa thể đứng dậy.'));
        return false;
      }
    }
    if (this.disposed) return false;
    this.seatId = null;
    this.controller.enabled = true;
    this.controller.focusMeditation(false);
    if (this.action !== 'bow') {
      if (this.action === 'rest' || this.action.startsWith('dance-')) this.network.action('idle');
      this.setAction('idle');
    }
    setState({ seated: null });
    if (!this.network.joined) this.environment.setOccupied({});
    return true;
  }
  async bow(single = false) {
    if (!getState().joined) return;
    setState({ started: true });
    if (this.transitionBusy) return;
    if (this.action === 'bow') {
      this.bowLoop = !this.bowLoop;
      setState({ bowRunning: this.bowLoop });
      toast(this.bowLoop ? tr('Tiếp tục lễ sau lượt này.') : tr('Sẽ dừng khi hoàn tất lượt lễ hiện tại.'));
      return;
    }
    this.transitionBusy = true;
    try {
      if (!(await this.stand())) return;
      const revision = this.interactionRevision;
      this.controller.enabled = false;
      const positionAck = this.network.joined ? await this.syncInteractionPose(revision) : { ok: true };
      if (this.disposed || revision !== this.interactionRevision || !getState().joined) return;
      if (!positionAck.ok) {
        this.controller.enabled = true;
        return;
      }
      if (getState().bows >= getState().bowTarget) setState({ bows: 0 });
      this.bowLoop = !single;
      setState({ bowRunning: this.bowLoop });
      this.beginBow();
    } finally {
      this.transitionBusy = false;
    }
  }
  private beginBow() {
    this.controller.enabled = false;
    this.controller.target = null;
    this.controller.rotation = Math.PI;
    this.action = 'idle';
    this.setAction('bow');
    this.network.action('bow');
  }
  async greet() {
    if (!getState().joined) return;
    setState({ started: true });
    if (this.action === 'bow' || this.transitionBusy || this.action === 'greet') return;
    this.transitionBusy = true;
    try {
      if (!(await this.stand())) return;
      const revision = this.interactionRevision;
      this.controller.target = null;
      this.controller.enabled = false;
      const positionAck = this.network.joined ? await this.syncInteractionPose(revision) : { ok: true };
      if (this.disposed || revision !== this.interactionRevision || !getState().joined) return;
      if (!positionAck.ok) {
        this.controller.enabled = true;
        return;
      }
      this.setAction('greet');
      this.network.action('greet');
    } finally {
      this.transitionBusy = false;
    }
  }
  nextBead() {
    const previous = getState().beads;
    if (previous >= 108 && !this.continueMala) return;
    const beads = (previous % 108) + 1;
    setState({ beads });
    saveSetting('sansa-beads', String(beads));
    recordPractice({ beads: 1, cycles: beads === 108 ? 1 : 0 });
    if (this.haptics) navigator.vibrate?.(18);
    this.audio.bead();
    if (beads === 108) {
      this.audio.complete();
      toast(
        t(
          'Trọn một vòng 108 hạt. Nguyện tâm luôn an lành.',
          'One cycle of 108 beads is complete.',
          '염주 108알을 모두 돌렸습니다.',
        ),
      );
    }
  }
  resetBeads() {
    saveSetting('sansa-beads', '0');
    setState({ beads: 0 });
  }
  setBowTarget(target: number) {
    if (this.action === 'bow' || ![3, 21, 108, 1080].includes(target)) return;
    saveSetting('sansa-bow-target', String(target));
    setState({ bowTarget: target, bows: 0 });
  }
  clock() {
    return Date.now() + this.networkOffset;
  }
  getCeremony() {
    const configured = String(import.meta.env?.VITE_CEREMONY_TIMES_ICT || '');
    return ceremonyAt(this.clock(), ceremonyTimes([configured, this.extraCeremonies].join(',')));
  }
  setChant(mode: ChantMode) {
    if (mode !== 'off' && !getState().sound) this.setSound(true);
    const ceremony = this.getCeremony();
    this.audio.setChant(
      mode,
      mode === 'community' ? (ceremony.active ? ceremony.start : null) : Date.now(),
      this.clock(),
    );
  }
  private tickCeremony() {
    if (!getState().joined) return;
    const ceremony = this.getCeremony();
    if (this.audio.chantMode === 'community')
      this.audio.setChant('community', ceremony.active ? ceremony.start : null, this.clock());
    const key = String(ceremony.start);
    if (this.reminder && ceremony.active && this.lastReminder !== key) {
      this.lastReminder = key;
      toast(
        t(
          'Đã đến giờ tụng niệm chung.',
          'The shared chanting service has begun.',
          '공동 염불 시간이 시작되었습니다.',
        ),
      );
      if (this.completionBell) this.audio.bell(0.55);
    }
    const now = new Date();
    const time = [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
    if (this.dailyReminder === time && this.lastDailyReminder !== localDate(now)) {
      this.lastDailyReminder = localDate(now);
      toast(
        t('Đã đến giờ thực tập của bạn.', 'It is time for your daily practice.', '하루 수행 시간입니다.'),
      );
      if (this.completionBell) this.audio.bell(0.55);
    }
  }
  private stopGuide() {
    if (this.guidedLap) this.controller.target = null;
    this.guidedLap = false;
    this.guidedTarget = null;
  }
  private stopRituals() {
    this.stopGuide();
    this.lap.reset();
    this.autoMoktak = false;
    this.incensePosition = 0;
    this.offerings.reset();
  }
  private distance(p: { x: number; z: number }) {
    return Math.hypot(this.controller.x - p.x, this.controller.z - p.z);
  }
  nearPagoda() {
    return Math.abs(this.distance(PAGODA) - PAGODA.radius) < 1.8;
  }
  nearMusic() {
    return this.distance(MOONLIGHT) <= MOONLIGHT.radius;
  }
  async primaryRitual() {
    if (!this.nearMusic()) return this.bow();
    if (this.action === 'dance-step' || this.action === 'dance-sway') {
      await this.stand();
    } else await this.emote('dance-sway');
  }
  nearIncense() {
    return this.distance(INTERACTION_POINTS.altar) <= INTERACTION_POINTS.altar.radius;
  }
  async guideLap() {
    if (this.guidedLap) {
      this.stopGuide();
      return;
    }
    if (!this.nearPagoda() || !getState().joined || this.action === 'bow' || !(await this.stand())) return;
    this.guideAngle = Math.atan2(this.controller.z - PAGODA.z, this.controller.x - PAGODA.x);
    this.guidedLap = true;
  }
  async incense() {
    if (!this.nearIncense() || !this.network.joined || this.practiceRequested || this.action === 'bow')
      return;
    this.practiceRequested = true;
    try {
      if (this.incensePosition) {
        await this.network.request('incense:cancel');
        return;
      }
      if (!(await this.stand())) return;
      const position = await this.syncInteractionPose(this.interactionRevision);
      if (!position.ok) {
        toast(position.error || tr('Chưa đồng bộ được vị trí.'));
        return;
      }
      const ack = await this.network.request('incense:queue');
      if (!ack.ok)
        toast(
          ack.error ||
            t(
              'Chưa thể dâng hương.',
              'The incense offering could not start.',
              '향 공양을 시작할 수 없습니다.',
            ),
        );
    } finally {
      this.practiceRequested = false;
    }
  }
  async strikeMoktak(auto = false) {
    if (auto && this.autoMoktak) {
      this.autoMoktak = false;
      return;
    }
    if (!this.network.joined || this.practiceRequested || this.action === 'bow' || this.action === 'incense')
      return;
    this.practiceRequested = true;
    try {
      if (!(await this.stand())) return;
      this.autoMoktak = auto;
      await this.sendStrike(performance.now());
    } finally {
      this.practiceRequested = false;
    }
  }
  private async sendStrike(now: number) {
    if (this.pendingStrike || now < this.nextStrike) return;
    this.nextStrike = now + 60000 / this.tempo;
    this.pendingStrike = true;
    try {
      const ack = await this.network.request('action', { action: 'moktak' });
      if (!ack.ok) {
        this.autoMoktak = false;
        toast(
          ack.error || t('Chưa thể thỉnh mõ.', 'The wooden fish is unavailable.', '목탁을 칠 수 없습니다.'),
        );
      }
    } finally {
      this.pendingStrike = false;
    }
  }
  private tickPractice(now: number) {
    if (!getState().joined) return;
    const { x, z } = this.controller;
    if (this.lap.update(x, z)) {
      recordPractice({ laps: 1 });
      toast(
        t('Đã trọn một vòng kinh hành.', 'One pagoda circuit is complete.', '탑돌이 한 바퀴를 마쳤습니다.'),
      );
    }
    if (this.guidedLap) {
      const goal = this.guidedTarget;
      if (
        !this.nearPagoda() ||
        !this.controller.enabled ||
        (goal && !this.controller.target && Math.hypot(goal.x - x, goal.z - z) > 0.2)
      )
        this.stopGuide();
      else if (!goal || Math.hypot(goal.x - x, goal.z - z) < 0.18) {
        this.guideAngle += Math.PI / 18;
        const next = {
          x: PAGODA.x + PAGODA.radius * Math.cos(this.guideAngle),
          z: PAGODA.z + PAGODA.radius * Math.sin(this.guideAngle),
        };
        if (this.controller.setTarget(next.x, next.z)) this.guidedTarget = next;
        else this.stopGuide();
      }
    }
    if (this.controller.moving) {
      this.autoMoktak = false;
      if (now > this.nextStep) {
        this.audio.step();
        this.nextStep = now + (this.controller.running ? 320 : 475);
      }
    }
    if (this.autoMoktak && !document.hidden) void this.sendStrike(now);
    if (this.practiceStart !== null) {
      this.meditationTime = Math.max(0, (Date.now() - this.practiceStart) / 1000);
      if (
        this.meditationMinutes &&
        this.meditationTime >= this.meditationMinutes * 60 &&
        !this.meditationEnding
      ) {
        this.meditationEnding = true;
        void this.stand()
          .then((ok) => {
            if (ok && this.completionBell) this.audio.complete();
          })
          .finally(() => {
            this.meditationEnding = false;
          });
      }
    }
    if (this.elapsed > this.nextUI) {
      const falloff = (distance: number, radius: number) => Math.max(0, 1 - distance / radius);
      this.audio.setLocation(
        falloff(this.distance(BAMBOO), 22),
        Math.max(
          falloff(this.distance(LOTUS_LAKE), 24),
          falloff(this.distance(INTERACTION_POINTS.lantern), 13),
        ),
        falloff(this.distance(INTERACTION_POINTS.altar), 9),
        falloff(this.distance(MOONLIGHT), MOONLIGHT.radius + 4),
      );
    }
    this.offerings.update(this.clock());
  }
  async enter(spec = this.network.spec) {
    // Finish audio startup before exposing controls. A late entrance walk must
    // never replace an action the player already selected after onboarding.
    if (readSetting('sansa-sound-enabled', '1') === '1')
      try {
        await this.audio.start();
      } catch {
        this.audio.setMuted(true);
      }
    const joined = await this.changeRoom(spec);
    if (!joined) return false;
    this.controller.enabled = true;
    this.controller.setTarget(0, 11.5);
    setState({ started: true, joined: true, sound: !this.audio.muted });
    this.audio.bell();
    return true;
  }
  async createRoom(visibility: 'public' | 'private', room?: string) {
    const ack = await this.network.createRoom({
      visibility,
      room,
      region: this.network.spec.region,
      instance: 0,
    });
    if (!ack.ok || !ack.room) {
      toast(ack.error || tr('Chưa tạo được phòng.'));
      return false;
    }
    return this.enter(ack.room);
  }
  async leave() {
    this.stopRituals();
    this.audio.setChant('off', null);
    this.audio.setMuted(true);
    this.clearRecords();
    await this.stand();
    await this.network.leave();
    this.bowLoop = false;
    this.setAction('idle');
    this.controller.enabled = false;
    this.controller.resetCamera();
    this.clearRemotes();
    this.seenWorldEvents.clear();
    this.environment.resetInteractions();
    setState({
      joined: false,
      started: false,
      online: 0,
      players: [],
      messages: [],
      worldEvents: [],
      panel: null,
      bowRunning: false,
    });
  }
  async interact(meditationOnly = false) {
    const garden = this.nearRecordGarden();
    if (!meditationOnly && garden && !this.seatId) {
      setState({ panel: 'records', recordKind: garden, recordSlot: null });
      return;
    }
    if (this.seatId || this.action === 'rest' || this.action.startsWith('dance-')) {
      await this.stand();
      return;
    }
    if (!meditationOnly && this.nearPagoda()) {
      await this.guideLap();
      return;
    }
    if (!meditationOnly && this.nearMusic()) {
      setState({ panel: 'practice' });
      return;
    }
    if (this.action === 'pray') {
      this.setAction('idle');
      this.controller.enabled = true;
      this.network.action('idle');
      return;
    }
    const altar = INTERACTION_POINTS.altar;
    if (
      !meditationOnly &&
      Math.hypot(this.controller.x - altar.x, this.controller.z - altar.z) <= altar.radius
    ) {
      await this.emote('pray');
      return;
    }
    if (!meditationOnly) {
      for (const kind of ['bell', 'lantern'] as const) {
        const point = INTERACTION_POINTS[kind];
        if (Math.hypot(this.controller.x - point.x, this.controller.z - point.z) <= point.radius) {
          await this.interactWorld(kind);
          return;
        }
      }
    }
    const seat = SEATS.find(
      (s) => !this.seats[s.id] && Math.hypot(s.x - this.controller.x, s.z - this.controller.z) < 1.8,
    );
    if (seat) await this.meditate(seat.id);
    else toast(tr('Đến gần bồ đoàn để ngồi thiền, hoặc trước tượng Phật để cầu nguyện.'));
  }
  async emote(action: 'pray' | 'wave' | 'rest' | 'dance-sway' | 'dance-step') {
    if (!getState().joined || this.transitionBusy || this.action === 'bow') return;
    this.transitionBusy = true;
    try {
      if (!(await this.stand())) return;
      const revision = this.interactionRevision;
      this.controller.enabled = false;
      const positionAck = await this.syncInteractionPose(revision);
      if (this.disposed || revision !== this.interactionRevision || !getState().joined) return;
      if (!positionAck.ok) {
        this.controller.enabled = true;
        toast(positionAck.error || tr('Chưa đồng bộ được vị trí.'));
        return;
      }
      const ack = await this.network.request('action', { action });
      if (this.disposed || revision !== this.interactionRevision || !getState().joined) return;
      if (!ack.ok) {
        this.controller.enabled = true;
        toast(ack.error || tr('Chưa thể thực hiện.'));
        return;
      }
      if (action === 'pray') this.controller.rotation = Math.PI;
      this.setAction(action);
    } finally {
      this.transitionBusy = false;
    }
  }
  async interactWorld(kind: WorldInteractionKind) {
    if (!getState().joined || this.transitionBusy || this.action === 'bow') return;
    this.transitionBusy = true;
    try {
      if (!(await this.stand())) return;
      const revision = this.interactionRevision;
      this.controller.enabled = false;
      const positionAck = await this.syncInteractionPose(revision);
      if (this.disposed || revision !== this.interactionRevision || !getState().joined) return;
      if (!positionAck.ok) {
        toast(positionAck.error || tr('Chưa đồng bộ được vị trí.'));
        this.controller.enabled = true;
        return;
      }
      const ack = await this.network.interactWorld(kind);
      if (this.disposed || revision !== this.interactionRevision || !getState().joined) return;
      this.controller.enabled = true;
      if (!ack.ok) toast(ack.error || tr('Chưa thể tương tác.'));
    } finally {
      this.transitionBusy = false;
    }
  }
  inviteLink() {
    const url = new URL(location.href);
    const spec = this.network.spec;
    url.search = new URLSearchParams({
      room: spec.room,
      instance: String(spec.instance),
      region: spec.region,
      ...(spec.invite ? { invite: spec.invite } : {}),
    }).toString();
    return url.toString();
  }
  private nearRecordGarden() {
    const zone = LANDMARKS.find(
      (p) =>
        (p.id === 'wishes' || p.id === 'reflection') &&
        Math.hypot(this.controller.x - p.x, this.controller.z - p.z) < 10,
    );
    return zone ? (zone.id === 'wishes' ? 'wish' : 'reflection') : null;
  }
  setSound(enabled: boolean) {
    saveSetting('sansa-sound-enabled', enabled ? '1' : '0');
    this.audio.setMuted(!enabled);
    setState({ sound: enabled });
  }
  toggleChannel(channel: string) {
    this.audio.toggle(channel);
    setState({ channels: { ...this.audio.channels } });
  }
  setVolume(v: number) {
    this.audio.setVolume(v);
    setState({ volume: v });
  }
  async changeRoom(spec: RoomSpec) {
    const previous = this.roomChange;
    const change = (async () => {
      if (previous) await previous;
      if (this.disposed) return false;
      return this.performRoomChange(spec);
    })();
    this.roomChange = change;
    try {
      return await change;
    } finally {
      if (this.roomChange === change) this.roomChange = null;
    }
  }
  private async performRoomChange(spec: RoomSpec) {
    if (this.transitionBusy) return false;
    this.transitionBusy = true;
    this.stopRituals();
    this.interactionRevision++;
    if (this.claimFinished) await this.claimFinished;
    this.bowLoop = false;
    this.pendingSeat = null;
    this.seatId = null;
    this.controller.enabled = true;
    this.controller.focusMeditation(false);
    this.setAction('idle');
    setState({ bowRunning: false, seated: null, pendingSeat: null, panel: null });
    try {
      const ack = await this.network.join(spec);
      if (ack.ok) {
        this.selfId = '';
        if (ack.snapshot) this.snapshot(ack.snapshot);
        const url = new URL(location.href);
        url.search = new URLSearchParams({
          room: spec.room,
          instance: String(spec.instance),
          region: spec.region,
          ...(spec.invite ? { invite: spec.invite } : {}),
        }).toString();
        history.replaceState(null, '', url);
        const historyAck = await this.network.chatHistory();
        setState({ messages: historyAck.messages || [] });
        const worldHistory = await this.network.worldHistory();
        for (const event of worldHistory.events || []) this.worldEvent(event, true);
        toast(tr('Đã vào phòng {0}.', spec.room));
        setState({ joined: true });
      }
      return ack.ok;
    } finally {
      this.transitionBusy = false;
    }
  }
  async updateIdentity(name: string, color: string, avatar: AvatarStyle = getState().avatar) {
    saveSetting('an-nhien-name', name);
    saveSetting('an-nhien-color', color);
    saveSetting('sansa-avatar', avatar);
    setState({ name, color, avatar });
    this.local.setName(name);
    if (color !== this.network.color || avatar !== this.network.avatar) {
      this.scene.remove(this.local.group);
      this.local.dispose();
      this.local = createCharacter(name, color, avatar);
      this.scene.add(this.local.group);
    }
    this.network.name = name;
    this.network.color = color;
    this.network.avatar = avatar;
    if (this.network.joined) await this.changeRoom(this.network.spec);
  }
  resetCamera() {
    this.controller.resetCamera();
  }
  private currentPose() {
    return {
      x: this.controller.x,
      z: this.controller.z,
      rotation: this.controller.rotation,
      action: this.action,
      actionAt: this.actionAt,
    };
  }
  private async syncInteractionPose(revision: number) {
    let ack = await this.network.syncPose(this.currentPose());
    // Reconcile first, then acknowledge the authoritative position once. Never
    // retry an action RPC, and never cross a room change or a cancelled action.
    if (ack.corrected && !this.disposed && revision === this.interactionRevision && this.network.joined)
      ack = await this.network.syncPose(this.currentPose());
    return ack;
  }
  private sendPose() {
    this.network.pose(this.currentPose());
  }
  private tick = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min((now - this.previous) / 1000 || 0.016, 0.05);
    this.previous = now;
    this.elapsed += dt;
    this.controller.update(dt, this.network.canPredict(this.controller.x, this.controller.z));
    if (this.controller.moving && !getState().started) setState({ started: true });
    if (this.action === 'bow') {
      if (Date.now() - this.actionAt >= BOW_DURATION) {
        const target = getState().bowTarget;
        const bows = Math.min(target, getState().bows + 1);
        setState({ bows });
        recordPractice({ bows: 1 });
        if (bows === target) {
          this.audio.complete();
          toast(target + t(' lễ đã viên mãn.', ' bows completed.', '회 절을 마쳤습니다.'));
          this.bowLoop = false;
        }
        if (this.bowLoop) this.beginBow();
        else {
          this.setAction('idle');
          this.controller.enabled = true;
          setState({ bowRunning: false });
          this.network.action('idle');
        }
      }
    } else if (['greet', 'wave', 'pray', 'incense', 'moktak'].includes(this.action)) {
      const duration =
        this.action === 'pray'
          ? 7000
          : this.action === 'incense'
            ? 4000
            : this.action === 'moktak'
              ? 480
              : 2200;
      if (Date.now() - this.actionAt > duration) {
        this.setAction('idle');
        this.controller.enabled = true;
        this.network.action('idle');
      }
    } else if (this.action !== 'sit' && this.action !== 'rest' && !this.action.startsWith('dance-'))
      this.setAction(this.controller.moving ? (this.controller.running ? 'run' : 'walk') : 'idle');
    if (this.pendingSeat && !this.claiming) {
      const seat = SEATS.find((s) => s.id === this.pendingSeat)!;
      if (Math.hypot(this.controller.x - seat.x, this.controller.z - seat.z) < 0.38) void this.claimSeat();
      else if (!this.controller.target) {
        this.pendingSeat = null;
        setState({ pendingSeat: null });
      }
    }
    this.tickPractice(now);
    const targetY = groundHeight(this.controller.x, this.controller.z) + (this.action === 'sit' ? 0.15 : 0);
    this.local.group.position.set(
      this.controller.x,
      THREE.MathUtils.damp(this.local.group.position.y, targetY, 14, dt),
      this.controller.z,
    );
    this.local.group.rotation.y = this.controller.rotation;
    this.local.update(dt, this.elapsed, this.action, (Date.now() - this.actionAt) / 1000);
    const alpha = 1 - Math.exp(-12 * dt);
    this.remotes.forEach(({ avatar, data }) => {
      const distance = Math.hypot(data.x - this.controller.x, data.z - this.controller.z);
      avatar.group.visible = !getState().hiddenIds.includes(data.id);
      avatar.setDetail(distance < 14);
      avatar.setLabelVisible(distance < 10 && !getState().hiddenIds.includes(data.id));
      avatar.group.position.lerp(
        this.remotePosition.set(
          data.x,
          groundHeight(data.x, data.z) + (data.action === 'sit' ? 0.15 : 0),
          data.z,
        ),
        alpha,
      );
      const diff = Math.atan2(
        Math.sin(data.rotation - avatar.group.rotation.y),
        Math.cos(data.rotation - avatar.group.rotation.y),
      );
      avatar.group.rotation.y += diff * alpha;
      avatar.update(
        dt,
        this.elapsed,
        data.action,
        Math.max(0, (Date.now() + this.networkOffset - data.actionAt) / 1000),
      );
    });
    this.environment.update(
      this.elapsed,
      dt,
      { x: this.controller.x, z: this.controller.z },
      this.camera.position,
    );
    if (this.marker.visible) {
      const pulse = 1 + Math.sin(this.elapsed * 5) * 0.08;
      this.marker.scale.setScalar(pulse);
      if (this.elapsed > this.markerUntil) this.marker.visible = false;
    }
    if (this.elapsed > this.nextSend) {
      this.sendPose();
      this.nextSend = this.elapsed + 0.08;
    }
    if (this.elapsed > this.nextUI) {
      const lightX = 2 * Math.round(this.controller.x / 2),
        lightZ = 2 * Math.round(this.controller.z / 2);
      this.sun.target.position.set(lightX, 0, lightZ);
      this.sun.position.set(lightX - 24, 36, lightZ + 18);
      this.updateDaylight();
      const state = getState();
      const visited = LANDMARKS.filter(
        (p) => Math.hypot(this.controller.x - p.x, this.controller.z - p.z) < 4,
      ).map((p) => p.id);
      const altar = INTERACTION_POINTS.altar;
      const closeAltar = Math.hypot(this.controller.x - altar.x, this.controller.z - altar.z) < altar.radius;
      const closeSeat = SEATS.some(
        (s) => !this.seats[s.id] && Math.hypot(this.controller.x - s.x, this.controller.z - s.z) < 1.8,
      );
      setState({
        x: this.controller.x,
        z: this.controller.z,
        meditationSeconds: Math.floor(this.meditationTime),
        visited: state.joined ? [...new Set([...state.visited, ...visited])] : state.visited,
        interaction: this.nearRecordGarden()
          ? this.nearRecordGarden() === 'wish'
            ? tr('Vườn đèn ước')
            : tr('Sân suy ngẫm')
          : this.seatId
            ? tr('Đứng dậy')
            : this.action === 'rest' || this.action.startsWith('dance-')
              ? t('Kết thúc', 'Finish', '마침')
              : this.nearPagoda()
                ? this.guidedLap
                  ? t('Dừng kinh hành', 'Stop walking', '탑돌이 중지')
                  : t('Kinh hành', 'Walk around the pagoda', '탑돌이')
                : this.nearMusic()
                  ? t('Sân trăng', 'Moonlight courtyard', '달빛 마당')
                  : this.action === 'pray'
                    ? tr('Kết thúc cầu nguyện')
                    : closeAltar
                      ? tr('Cầu nguyện')
                      : closeSeat
                        ? tr('Ngồi thiền')
                        : Math.hypot(
                              this.controller.x - INTERACTION_POINTS.bell.x,
                              this.controller.z - INTERACTION_POINTS.bell.z,
                            ) <= INTERACTION_POINTS.bell.radius
                          ? tr('Thỉnh chuông')
                          : Math.hypot(
                                this.controller.x - INTERACTION_POINTS.lantern.x,
                                this.controller.z - INTERACTION_POINTS.lantern.z,
                              ) <= INTERACTION_POINTS.lantern.radius
                            ? tr('Thả đèn hoa đăng')
                            : '',
      });
      this.nextUI = this.elapsed + 0.25;
    }
    if (getState().quality === 'auto' && !this.automaticLow) {
      this.slowFrames = dt > 0.033 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
      if (this.slowFrames > 180) {
        this.automaticLow = true;
        this.setQuality('auto');
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.sampleFrames++;
    if (now - this.sampleStart > 2000) {
      setState({
        fps: Math.round((this.sampleFrames * 1000) / (now - this.sampleStart)),
        drawCalls: this.renderer.info.render.calls,
      });
      this.sampleStart = now;
      this.sampleFrames = 0;
    }
    this.frame = requestAnimationFrame(this.tick);
  };
  dispose() {
    window.removeEventListener('pagehide', this.finishPracticeOnExit);
    clearInterval(this.ceremonyTimer);
    this.setAction('idle');
    this.offerings.dispose();
    this.disposed = true;
    this.interactionRevision++;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.controller.dispose();
    window.removeEventListener('keydown', this.onInteractionKey);
    this.network.dispose();
    this.audio.dispose();
    this.clearRemotes();
    this.local.dispose();
    this.environment.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.DirectionalLight) o.shadow.dispose();
    });
    this.marker.geometry.dispose();
    (this.marker.material as THREE.Material).dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
