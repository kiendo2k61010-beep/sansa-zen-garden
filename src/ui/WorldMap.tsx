import { useState } from 'react';
import { Map } from 'lucide-react';
import { LANDMARKS } from '../../shared/world';
import { LOTUS_LAKE, PAGODA, VILLAGE_PATHS, WORLD_BOUNDS } from '../../shared/village';
import type { TempleEngine } from '../scene/engine';
import { useGame } from '../state';
import { landmarkName } from '../landmarkLabels';
import { useLocale } from '../i18n';
import './map.css';

export function MiniMap({ engine }: { engine: TempleEngine | null }) {
  const game = useGame(),
    { t } = useLocale();
  const [expanded, setExpanded] = useState(false),
    [fast, setFast] = useState(false);
  const [selected, setSelected] = useState<string>('temple');
  const prefix = t('Đi đến', 'Go to', '이동');
  function go(p: (typeof LANDMARKS)[number]) {
    setSelected(p.id);
    if (expanded && fast && game.status === 'online') void engine?.fastTravel(p.id);
    else void engine?.navigate(p.x, p.z);
  }
  const detailWidth = 58,
    detailHeight = 44;
  const x = Math.max(WORLD_BOUNDS.minX, Math.min(WORLD_BOUNDS.maxX - detailWidth, game.x - detailWidth / 2));
  const z = Math.max(
    WORLD_BOUNDS.minZ,
    Math.min(WORLD_BOUNDS.maxZ - detailHeight, game.z - detailHeight / 2),
  );
  const view = expanded ? '-70 -65 140 126' : `${x} ${z} ${detailWidth} ${detailHeight}`;
  const label = t('Bản đồ khu chùa', 'Temple map', '사찰 지도');
  return (
    <section className={`minimap ${expanded ? 'expanded' : ''}`} aria-label={label}>
      <button
        className="minimap-heading"
        aria-label={t('Mở minimap', 'Toggle world map', '지도 열기')}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <Map size={14} />
        <span>
          {expanded ? t('Thu bản đồ', 'Close map', '지도 닫기') : t('Khu chùa', 'Temple grounds', '사찰')}
        </span>
        <small>{t('BẮC ↑', 'N ↑', '북 ↑')}</small>
      </button>
      <svg viewBox={view} role="group" aria-label={label}>
        <rect x="-70" y="-65" width="140" height="126" fill="#c9d3bd" />
        <path
          d="M-70-51Q-44-39-28-51T5-55T36-50T70-56V-65H-70Z M-70 32Q-58 21-59-6T-65-35H-70Z"
          fill="#a7bba3"
        />
        <path d="M-70-44Q-47-34-26-45T7-50T39-43T70-49" fill="none" stroke="#b5c5af" strokeWidth="1" />
        {VILLAGE_PATHS.map((path, i) => (
          <polyline
            key={i}
            points={path.map((p) => p.join(',')).join(' ')}
            fill="none"
            stroke="#f2e8d1"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        ))}
        <path d="M0 29V8M-25 20H23M-23-15V20M21-14V20" stroke="#f2e8d1" strokeWidth="2.6" fill="none" />
        <rect x="-10" y="-13" width="20" height="22" rx="1" fill="#a78b68" />
        <path d="M-10-2H10M0-13V9" stroke="#d8c5a6" strokeWidth=".65" />
        <ellipse cx="14" cy="13" rx="5" ry="3.8" fill="#87aaa0" />
        <ellipse cx={LOTUS_LAKE.x} cy={LOTUS_LAKE.z} rx={LOTUS_LAKE.rx} ry={LOTUS_LAKE.rz} fill="#87aaa0" />
        <path d="M50 26V38" stroke="#a18866" strokeWidth="1.9" />
        <rect x="17" y="-20" width="8" height="7" rx="1" fill="#aa9073" />
        <circle cx={PAGODA.x} cy={PAGODA.z} r={PAGODA.radius} fill="none" stroke="#f3e9d2" strokeWidth="2" />
        <rect x="42" y="-41" width="6" height="6" fill="#8b7764" transform="rotate(45 45 -38)" />
        <path d="M-25 17h3m3 8h3m3-8h3M-55 6h6M-12-54h6M-3 43h6" stroke="#a88a65" strokeWidth="2.5" />
        <g
          role="button"
          tabIndex={0}
          className="map-destination"
          aria-label={prefix + ' ' + t('Tượng Phật', 'Buddha altar', '불단')}
          onClick={() => void engine?.navigate(0, -6.2)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              void engine?.navigate(0, -6.2);
            }
          }}
        >
          <circle cx="0" cy="-6.2" r="2.4" fill="transparent" />
          <circle cx="0" cy="-6.2" r="0.9" fill="#b7944b" />
        </g>
        {LANDMARKS.map((p) => (
          <g
            key={p.id}
            className="map-destination"
            role="button"
            tabIndex={0}
            aria-label={prefix + ' ' + landmarkName(p)}
            onClick={() => go(p)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                go(p);
              }
            }}
          >
            <title>{landmarkName(p)}</title>
            <circle cx={p.x} cy={p.z} r={expanded ? 3.4 : 2.3} fill="transparent" />
            <circle
              cx={p.x}
              cy={p.z}
              r={expanded ? 1.4 : 0.77}
              fill={game.visited.includes(p.id) ? '#70593f' : '#8b967f'}
            />
            {expanded && (p.id === 'temple' || Math.abs(p.x) > 32 || Math.abs(p.z) > 29) && (
              <text x={p.x} y={p.z - 2.6} textAnchor="middle">
                {landmarkName(p)}
              </text>
            )}
          </g>
        ))}
        {game.players
          .filter((p) => p.id !== game.selfId && !game.hiddenIds.includes(p.id))
          .map((p) => (
            <circle key={p.id} cx={p.x} cy={p.z} r="1" fill="#faf6e9" stroke="#806d56" strokeWidth=".35" />
          ))}
        <circle
          data-player-marker="self"
          cx={game.x}
          cy={game.z}
          r={expanded ? 1.7 : 1.35}
          fill="#ba712f"
          stroke="#fff6dc"
          strokeWidth=".65"
        />
      </svg>
      {expanded && (
        <div className="map-route">
          <label>
            <input
              type="checkbox"
              checked={fast && game.status === 'online'}
              disabled={game.status !== 'online'}
              onChange={(e) => setFast(e.target.checked)}
            />
            {t('Dịch chuyển nhanh', 'Fast travel', '빠른 이동')}
          </label>
          <div>
            <select
              aria-label={t('Địa điểm', 'Destination', '목적지')}
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              {LANDMARKS.map((p) => (
                <option key={p.id} value={p.id}>
                  {landmarkName(p)}
                </option>
              ))}
            </select>
            <button onClick={() => go(LANDMARKS.find((p) => p.id === selected)!)}>
              {t('Đi đến', 'Go', '이동')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
