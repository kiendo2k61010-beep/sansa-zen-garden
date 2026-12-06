import { useState } from 'react';
import { BookOpen, Check, Flag, Flower2, Pencil, Search, Trash2 } from 'lucide-react';
import { RECORD_TEXT_LIMIT, SLOT_COUNT, type SharedRecord } from '../../shared/records';
import { LANDMARKS } from '../../shared/world';
import type { TempleEngine } from '../scene/engine';
import { useLocale } from '../i18n';
import { recordClient } from '../records';
import { setState, useGame } from '../state';

const palette = { amber: '#d9a447', rose: '#ba7072', jade: '#689181', blue: '#708cac' };
const slots = Array.from({ length: SLOT_COUNT }, (_, i) => i);

export function RecordsPanel({ engine }: { engine: TempleEngine }) {
  const game = useGame(),
    { t } = useLocale();
  const kind = game.recordKind,
    wish = kind === 'wish';
  const [mine, setMine] = useState(false),
    [search, setSearch] = useState('');
  const [draft, setDraft] = useState(''),
    [color, setColor] = useState<SharedRecord['color']>('amber');
  const [form, setForm] = useState<SharedRecord['form']>('tile');
  const [edit, setEdit] = useState(''),
    [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const book = recordClient(engine.network);
  const rows = game.records.filter((row) => row.kind === kind);
  const selected = rows.find((row) => row.slot === game.recordSlot);
  const limit = RECORD_TEXT_LIMIT[kind];
  const zone = LANDMARKS.find((p) => p.id === (wish ? 'wishes' : 'reflection'))!;
  const nearby = Math.hypot(zone.x - game.x, zone.z - game.z) <= 14;
  const labels = {
    amber: t('Hổ phách', 'Amber', '호박색'),
    rose: t('Hồng sen', 'Lotus rose', '연분홍'),
    jade: t('Ngọc bích', 'Jade', '비취색'),
    blue: t('Lam', 'Indigo', '남색'),
  };
  const reset = () => {
    setDraft('');
    setEdit('');
    setConfirm('');
    setNotice('');
  };
  const changeSlot = (slot: number) => {
    reset();
    setState({ recordSlot: slot });
  };
  const run = async (op: () => Promise<unknown>, after: string) => {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try {
      await op();
      reset();
      setNotice(after);
      await engine.refreshRecords();
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : t('Vui lòng thử lại.', 'Please try again.', '다시 시도해 주세요.'),
      );
      await engine.refreshRecords();
    } finally {
      setBusy(false);
    }
  };
  const title = wish
    ? t('Vườn đèn ước', 'Wish Lantern Garden', '소원등 정원')
    : t('Sân suy ngẫm', 'Reflection Courtyard', '사색의 마당');
  return (
    <section className="garden-book">
      <div className="panel-heading">
        <h2>{title}</h2>
        <p>
          {t(
            'Lời nhắn được chia sẻ với khách trong phòng này.',
            'Messages are shared with visitors in this room.',
            '이 방의 방문객에게 글이 공개됩니다.',
          )}
        </p>
      </div>
      <div className="entry-tabs" role="group">
        {(['wish', 'reflection'] as const).map((k) => (
          <button
            key={k}
            disabled={busy}
            aria-pressed={kind === k}
            onClick={() => {
              reset();
              setSearch('');
              setState({ recordKind: k, recordSlot: null });
            }}
          >
            {k === 'wish' ? t('Đèn ước', 'Wishes', '소원등') : t('Suy ngẫm', 'Reflections', '사색')}
          </button>
        ))}
      </div>
      {game.recordError ? (
        <div role="alert">
          <p>{game.recordError}</p>
          <button className="secondary" onClick={engine.refreshRecords}>
            {t('Thử lại', 'Retry', '다시 시도')}
          </button>
        </div>
      ) : !game.recordsReady ? (
        <p role="status">{t('Đang mở sổ…', 'Opening the garden book…', '기록을 여는 중…')}</p>
      ) : (
        <>
          <fieldset className="placement" disabled={busy}>
            <legend>
              {wish
                ? t('Chọn móc đèn', 'Choose a hook', '등걸이 선택')
                : t('Chọn vị trí trong sân', 'Choose a courtyard spot', '마당 자리 선택')}
            </legend>
            <div>
              {slots.map((slot) => {
                const placed = rows.find((row) => row.slot === slot);
                return (
                  <button
                    key={slot}
                    aria-pressed={game.recordSlot === slot}
                    aria-label={`${slot + 1} · ${placed ? t('Đã đặt', 'Occupied', '사용 중') : t('Còn trống', 'Available', '빈자리')}`}
                    style={placed ? { background: palette[placed.color], color: '#211d18' } : undefined}
                    onClick={() => changeSlot(slot)}
                  >
                    {slot + 1}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {selected && edit !== selected.id && (
            <article className="record-detail">
              <span className="record-label">
                {t('Vị trí', 'Spot', '자리')} {selected.slot + 1} · {labels[selected.color]}
              </span>
              <blockquote>{selected.text}</blockquote>
              <div className="record-actions">
                {selected.owned ? (
                  <>
                    <button
                      disabled={busy}
                      onClick={() => {
                        setDraft(selected.text);
                        setForm(selected.form);
                        setColor(selected.color);
                        setEdit(selected.id);
                        setNotice('');
                      }}
                    >
                      <Pencil size={14} />
                      {t('Sửa', 'Edit', '수정')}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirm !== selected.id
                          ? setConfirm(selected.id)
                          : void run(
                              () => book.remove(selected.id),
                              t('Đã xóa lời nhắn.', 'Message removed.', '글을 삭제했습니다.'),
                            )
                      }
                    >
                      <Trash2 size={14} />
                      {confirm === selected.id
                        ? t('Xác nhận xóa', 'Confirm removal', '삭제 확인')
                        : t('Xóa', 'Remove', '삭제')}
                    </button>
                  </>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => book.report(selected.id),
                        t('Đã gửi báo cáo.', 'Report submitted.', '신고를 접수했습니다.'),
                      )
                    }
                  >
                    <Flag size={14} />
                    {t('Báo cáo', 'Report', '신고')}
                  </button>
                )}
              </div>
            </article>
          )}
          {game.recordSlot !== null && (!selected || edit === selected.id) && (
            <form
              className="message-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (game.recordSlot === null || !draft.trim() || Array.from(draft).length > limit) return;
                const values = { text: draft.trim(), color, form: wish ? ('lantern' as const) : form };
                void run(
                  () =>
                    edit ? book.edit(edit, values) : book.create({ ...values, kind, slot: game.recordSlot! }),
                  t('Đã lưu lời nhắn.', 'Message saved.', '글을 저장했습니다.'),
                );
              }}
            >
              <label>
                {wish
                  ? t('Điều bạn mong ước', 'Your wish', '소원 한 줄')
                  : t('Lời nhắn của bạn', 'Your reflection', '남기고 싶은 글')}
                <textarea
                  required
                  value={draft}
                  rows={3}
                  onChange={(e) => setDraft(Array.from(e.target.value).slice(0, limit).join(''))}
                />
              </label>
              <div className="record-options">
                <div className="swatches">
                  {(Object.keys(palette) as (keyof typeof palette)[]).map((c) => (
                    <button
                      type="button"
                      key={c}
                      title={labels[c]}
                      aria-label={labels[c]}
                      aria-pressed={color === c}
                      style={{ background: palette[c] }}
                      onClick={() => setColor(c)}
                    >
                      {color === c && <Check size={15} />}
                    </button>
                  ))}
                </div>
                <small>
                  {Array.from(draft).length}/{limit}
                </small>
              </div>
              {!wish && (
                <label>
                  {t('Vật mang lời nhắn', 'Place as', '기록 형태')}
                  <select value={form} onChange={(e) => setForm(e.target.value as SharedRecord['form'])}>
                    <option value="tile">{t('Phiến đá', 'Stone tile', '돌 타일')}</option>
                    <option value="lantern">{t('Đèn lồng', 'Lantern', '등불')}</option>
                  </select>
                </label>
              )}
              <div className="record-preview" aria-label={t('Xem trước', 'Preview', '미리보기')}>
                <i
                  className={wish || form === 'lantern' ? 'paper-lantern' : 'stone-tile'}
                  style={{ backgroundColor: palette[color] }}
                />
                <span>{draft || `${title} · ${game.recordSlot + 1}`}</span>
              </div>
              {!edit && !nearby ? (
                <button
                  className="primary"
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (!(await engine.fastTravel(zone.id)))
                      setNotice(
                        t(
                          'Hãy hoàn tất nghi thức rồi thử lại.',
                          'Finish your current practice and try again.',
                          '수행을 마친 뒤 다시 시도하세요.',
                        ),
                      );
                  }}
                >
                  {t('Đến địa điểm để đặt', 'Travel here to place it', '자리로 이동하기')}
                </button>
              ) : (
                <button className="primary" disabled={busy || !draft.trim()}>
                  {edit
                    ? t('Lưu thay đổi', 'Save changes', '변경 저장')
                    : wish
                      ? t('Treo đèn', 'Hang lantern', '등 걸기')
                      : t('Đặt lời nhắn', 'Place reflection', '기록 놓기')}
                </button>
              )}
            </form>
          )}
          <div className="record-browser">
            <h3>
              <BookOpen size={18} />
              {t('Sổ lưu bút', 'Garden book', '방명록')}
            </h3>
            <label className="record-search">
              <Search size={16} />
              <input
                aria-label={t('Tìm lời nhắn', 'Search messages', '글 검색')}
                placeholder={t('Tìm lời nhắn', 'Search messages', '글 검색')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label className="mine-filter">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
              {t('Bản ghi của tôi', 'My records', '내 기록')}
            </label>
            {rows
              .filter(
                (row) =>
                  (!mine || row.owned) &&
                  row.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
              )
              .map((row) => (
                <button key={row.id} className="garden-row" onClick={() => changeSlot(row.slot)}>
                  <Flower2 size={16} color={palette[row.color]} />
                  <span>{row.text}</span>
                  <small>{row.slot + 1}</small>
                </button>
              ))}
            {!rows.some(
              (row) =>
                (!mine || row.owned) &&
                row.text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
            ) && <p>{t('Chưa có lời nhắn phù hợp.', 'No matching messages.', '해당하는 글이 없습니다.')}</p>}
          </div>
        </>
      )}
      {notice && (
        <p className="form-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
