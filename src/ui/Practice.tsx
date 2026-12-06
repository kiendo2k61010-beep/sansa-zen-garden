import { useMemo, useState, useSyncExternalStore } from 'react';
import { BookOpen, CalendarDays, Clock3, Volume2, VolumeX } from 'lucide-react';
import { audioBuses } from '../audio';
import type { TempleEngine } from '../scene/engine';
import { journalRevision, listenJournal, localDate, readJournal } from '../practice';
import { useLocale } from '../i18n';
import { saveSetting, useGame } from '../state';
import './practice.css';

type Props = { engine: TempleEngine | null };
const clockText = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
};
export function RitualMixer({ engine }: Props) {
  const { t } = useLocale();
  const [, update] = useState(0);
  if (!engine) return null;
  const audio = engine.audio;
  const labels = {
    ambience: t('Thiên nhiên', 'Ambience', '환경음'),
    effects: t('Hiệu ứng', 'Effects', '효과음'),
    chant: t('Tụng niệm', 'Chanting', '염불'),
    music: t('Nhạc sân trăng', 'Moonlight music', '달빛 음악'),
  };
  return (
    <div className="ritual-mixer">
      {audioBuses.map((bus) => (
        <div className="ritual-track" key={bus}>
          <button
            type="button"
            aria-pressed={audio.mix[bus].muted}
            aria-label={labels[bus] + ' · ' + t('Tắt tiếng', 'Mute', '음소거')}
            onClick={() => {
              audio.setBus(bus, { muted: !audio.mix[bus].muted });
              update((v) => v + 1);
            }}
          >
            {audio.mix[bus].muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <label>
            {labels[bus]}
            <input
              type="range"
              aria-label={labels[bus]}
              min="0"
              max="1"
              step=".01"
              value={audio.mix[bus].level}
              onChange={(e) => {
                audio.setBus(bus, { level: Number(e.target.value) });
                update((v) => v + 1);
              }}
            />
          </label>
          <output>{Math.round(audio.mix[bus].level * 100)}%</output>
        </div>
      ))}
      <label className="ritual-check">
        <input
          type="checkbox"
          checked={audio.background}
          onChange={(e) => {
            audio.setBackground(e.target.checked);
            update((v) => v + 1);
          }}
        />
        {t('Phát khi chuyển thẻ', 'Play in background tabs', '백그라운드 재생')}
      </label>
    </div>
  );
}

function Ceremonies({ engine }: { engine: TempleEngine }) {
  useGame();
  const { t, lang } = useLocale();
  const [extra, setExtra] = useState(engine.extraCeremonies),
    [invalid, setInvalid] = useState(false);
  const now = engine.clock(),
    schedule = engine.getCeremony();
  const anchor = schedule.active ? schedule.start : schedule.next;
  const time = (stamp: number, zone: string) =>
    new Intl.DateTimeFormat(lang, {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(stamp);
  return (
    <div className="ritual-section">
      <h3>{t('Khóa niệm Phật', 'Chanting service', '염불 의식')}</h3>
      <p>Nam mô A Di Đà Phật · {t('giọng tổng hợp', 'synthesized voice', '합성 음성')}</p>
      <dl className="ritual-stat">
        <dt>{t('Hàn Quốc', 'Korea', '한국')}</dt>
        <dd>05:00 · 18:00 KST</dd>
        <dt>{t('Việt Nam', 'Vietnam', '베트남')}</dt>
        <dd>03:00 · 16:00 ICT</dd>
      </dl>
      <div className="ritual-clock">
        <Clock3 size={19} />
        <span>
          {schedule.active
            ? t('Đang tụng chung', 'Service in progress', '의식 진행 중')
            : t('Khóa tiếp theo', 'Next service', '다음 의식')}{' '}
          <strong>{time(anchor, 'Asia/Ho_Chi_Minh')} ICT</strong>
        </span>
        <output>
          {clockText(((schedule.active ? schedule.start + 600000 : schedule.next) - now) / 1000)}
        </output>
      </div>
      <div className="ritual-options" role="group" aria-label={t('Tụng niệm', 'Chanting', '염불')}>
        {(['off', 'private', 'community'] as const).map((mode) => (
          <button
            key={mode}
            aria-pressed={engine.audio.chantMode === mode}
            onClick={() => engine.setChant(mode)}
          >
            {mode === 'off'
              ? t('Tắt', 'Off', '끄기')
              : mode === 'private'
                ? t('Niệm riêng', 'Private', '개인')
                : t('Theo thời khóa', 'Join schedule', '시간표 참여')}
          </button>
        ))}
      </div>
      <label className="ritual-check">
        <input
          type="checkbox"
          checked={engine.reminder}
          onChange={(e) => {
            engine.reminder = e.target.checked;
            saveSetting('sansa-reminder', engine.reminder ? '1' : '0');
          }}
        />
        {t('Nhắc khóa lễ khi đang ở chùa', 'Remind me during my visit', '방문 중 의식 알림')}
      </label>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const values = extra
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const ok = values.every((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s));
          setInvalid(!ok);
          if (ok) {
            engine.extraCeremonies = values.join(', ');
            saveSetting('sansa-ceremonies-ict', engine.extraCeremonies);
            setExtra(engine.extraCeremonies);
          }
        }}
      >
        <label>
          {t(
            'Thêm giờ tụng tại máy này (ICT)',
            'Additional times on this device (ICT)',
            '이 기기의 추가 시간 (ICT)',
          )}
          <input
            value={extra}
            maxLength={72}
            placeholder="07:30, 19:00"
            onChange={(e) => setExtra(e.target.value)}
          />
        </label>
        {invalid && (
          <small role="alert">
            {t('Nhập giờ theo dạng 07:30, 19:00.', 'Use 07:30, 19:00.', '07:30, 19:00 형식으로 입력하세요.')}
          </small>
        )}
        <button className="secondary" type="submit">
          {t('Lưu thời khóa', 'Save schedule', '시간표 저장')}
        </button>
      </form>
    </div>
  );
}

function Journal({ engine }: { engine: TempleEngine }) {
  const { t, lang } = useLocale();
  const rev = useSyncExternalStore(listenJournal, journalRevision);
  const journal = useMemo(() => readJournal(), [rev]);
  const [date, setDate] = useState(localDate());
  const day = journal.days[date];
  const metrics = [
    ['bows', t('Lượt lễ', 'Bows', '절')],
    ['beads', t('Hạt đã lần', 'Beads counted', '염주알')],
    ['cycles', t('Vòng 108 hạt', 'Mala cycles', '염주 회차')],
    ['sessions', t('Buổi thiền', 'Meditation sessions', '명상 횟수')],
    ['seconds', t('Thời gian thiền', 'Meditation time', '명상 시간')],
    ['laps', t('Vòng kinh hành', 'Pagoda rounds', '탑돌이')],
  ] as const;
  return (
    <div className="ritual-section">
      <label>
        <CalendarDays size={16} /> {t('Chọn ngày', 'Choose date', '날짜 선택')}
        <input type="date" value={date} max={localDate()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <table className="ritual-table">
        <thead>
          <tr>
            <th>{t('Thực tập', 'Practice', '수행')}</th>
            <th>{t('Trong ngày', 'Selected day', '선택한 날')}</th>
            <th>{t('Tổng', 'All time', '전체')}</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, title]) => {
            const format = (v: number) => (key === 'seconds' ? clockText(v) : v.toLocaleString(lang));
            return (
              <tr key={key}>
                <th>{title}</th>
                <td>{format(day?.[key] || 0)}</td>
                <td>{format(journal.total[key])}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <label>
        {t(
          'Nhắc thực tập mỗi ngày khi đang ở chùa',
          'Daily reminder during a visit',
          '방문 중 매일 수행 알림',
        )}
        <input
          type="time"
          value={engine.dailyReminder}
          onChange={(e) => {
            engine.dailyReminder = e.target.value;
            saveSetting('sansa-daily-reminder', e.target.value);
          }}
        />
      </label>
      <small>
        {t(
          'Nhật ký riêng được lưu trên trình duyệt này.',
          'Your private journal is saved in this browser.',
          '개인 일지는 이 브라우저에 저장됩니다.',
        )}
      </small>
    </div>
  );
}

export function PracticePanel({ engine }: Props) {
  const game = useGame(),
    { t } = useLocale(),
    [tab, setTab] = useState<'ritual' | 'journal' | 'schedule'>('ritual');
  if (!engine) return null;
  const resting = game.action === 'sit' || game.action === 'rest';
  return (
    <>
      <div className="panel-heading">
        <BookOpen size={22} />
        <h2>{t('Sổ thực hành', 'Practice journal', '수행 일지')}</h2>
      </div>
      <div className="ritual-options">
        {(['ritual', 'journal', 'schedule'] as const).map((id) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            {id === 'ritual'
              ? t('Thực tập', 'Practice', '수행')
              : id === 'journal'
                ? t('Nhật ký', 'Journal', '일지')
                : t('Thời khóa', 'Services', '의식')}
          </button>
        ))}
      </div>
      {tab === 'journal' ? (
        <Journal engine={engine} />
      ) : tab === 'schedule' ? (
        <Ceremonies engine={engine} />
      ) : (
        <div className="ritual-section">
          {engine.nearMusic() && (
            <>
              <h3>{t('Sân trăng', 'Moonlight courtyard', '달빛 마당')}</h3>
              <p>
                ♪ {t('Trăng trên mái ngói', 'Moon over the eaves', '처마 위의 달')} ·{' '}
                {t('đàn gảy', 'plucked strings', '발현악')}
              </p>
              <div className="ritual-options">
                {(['dance-sway', 'dance-step'] as const).map((a, i) => (
                  <button
                    key={a}
                    aria-pressed={a === game.action}
                    onClick={() => void (a === game.action ? engine.stand() : engine.emote(a))}
                  >
                    {i ? t('Bước theo nhạc', 'Step dance', '발걸음 춤') : t('Đung đưa', 'Sway', '흔들춤')}
                  </button>
                ))}
              </div>
              <button
                className="secondary"
                onClick={() => engine.audio.setBus('music', { muted: !engine.audio.mix.music.muted })}
              >
                {engine.audio.mix.music.muted
                  ? t('Mở nhạc', 'Unmute music', '음악 켜기')
                  : t('Tắt nhạc', 'Mute music', '음악 끄기')}
              </button>
            </>
          )}
          {engine.nearPagoda() && (
            <button className="secondary" onClick={() => void engine.guideLap()}>
              {engine.guidedLap
                ? t('Dừng kinh hành', 'Stop guided walk', '탑돌이 중지')
                : t('Kinh hành có hướng dẫn', 'Guided pagoda walk', '탑돌이 시작')}
            </button>
          )}
          {engine.nearIncense() && (
            <button className="secondary" onClick={() => void engine.incense()}>
              {engine.incensePosition
                ? t('Rời hàng', 'Leave queue', '대기 취소') + ' · ' + engine.incensePosition
                : t('Dâng hương', 'Offer incense', '향 올리기')}
            </button>
          )}
          <h3>{t('Lễ Phật', 'Bowing', '절 수행')}</h3>
          <label>
            {t('Số lễ trong thời thực tập', 'Practice target', '목표 횟수')}
            <select
              value={game.bowTarget}
              disabled={game.action === 'bow'}
              onChange={(e) => engine.setBowTarget(Number(e.target.value))}
            >
              {[3, 21, 108, 1080].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className="ritual-options">
            <button disabled={game.action === 'bow'} onClick={() => void engine.bow(true)}>
              {t('Một lễ', 'Single bow', '한 번 절')}
            </button>
            <button onClick={() => void engine.bow()}>
              {game.bowRunning
                ? t('Dừng sau lượt này', 'Stop after this bow', '이번 절에서 중지')
                : t('Lễ liên tục', 'Continuous bows', '연속 절')}
            </button>
          </div>
          <h3>{t('Ngồi lại', 'Meditation', '명상')}</h3>
          <label>
            {t('Hẹn giờ', 'Session timer', '수행 타이머')}
            <select
              value={engine.meditationMinutes}
              onChange={(e) => {
                engine.meditationMinutes = Number(e.target.value);
                saveSetting('sansa-meditation-minutes', e.target.value);
              }}
            >
              {[0, 1, 3, 5, 10, 15, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n ? n + ' ' + t('phút', 'min', '분') : t('Tự do', 'Open ended', '자유')}
                </option>
              ))}
            </select>
          </label>
          <div className="ritual-options">
            {resting ? (
              <button onClick={() => void engine.stand()}>
                {t('Kết thúc', 'Finish session', '명상 종료')} · {clockText(game.meditationSeconds)}
              </button>
            ) : (
              <>
                <button onClick={() => void engine.meditate()}>{t('Ngồi thiền', 'Sit', '좌선')}</button>
                <button onClick={() => void engine.emote('rest')}>
                  {t('Thiền đứng', 'Stand', '서서 명상')}
                </button>
              </>
            )}
          </div>
          <label className="ritual-check">
            <input
              type="checkbox"
              checked={engine.completionBell}
              onChange={(e) => {
                engine.completionBell = e.target.checked;
                saveSetting('sansa-completion-bell', engine.completionBell ? '1' : '0');
              }}
            />
            {t('Chuông cuối thời thiền', 'Completion bell', '마침 종소리')}
          </label>
          <h3>{t('Thỉnh mõ', 'Wooden fish', '목탁')}</h3>
          <label>
            {t('Nhịp', 'Tempo', '빠르기')} · {engine.tempo} BPM
            <input
              type="range"
              min={40}
              max={112}
              value={engine.tempo}
              onChange={(e) => {
                engine.tempo = Number(e.target.value);
                saveSetting('sansa-moktak-tempo', e.target.value);
              }}
            />
          </label>
          <div className="ritual-options">
            <button onClick={() => void engine.strikeMoktak()}>
              {t('Gõ một tiếng', 'Strike once', '한 번 치기')}
            </button>
            <button aria-pressed={engine.autoMoktak} onClick={() => void engine.strikeMoktak(true)}>
              {engine.autoMoktak
                ? t('Dừng nhịp', 'Stop rhythm', '멈춤')
                : t('Gõ đều', 'Start rhythm', '자동 연주')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
