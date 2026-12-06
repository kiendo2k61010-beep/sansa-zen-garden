import { Color } from 'three';
export const phases = ['night', 'sunrise', 'day', 'sunset'] as const;
export type Phase = (typeof phases)[number];
export type DayMode = Phase | 'cycle';
const skies = ['#323e59', '#dbc1a9', '#d7e1cf', '#bd9c98'].map((c) => new Color(c));
const beams = ['#aabce7', '#ffd7a6', '#ffe4b3', '#ffc59c'].map((c) => new Color(c));
const powers = [0.8, 2.1, 3.1, 1.9];
export function daylight(mode: DayMode, time: number, sky: Color, beam: Color) {
  const clock = mode === 'cycle' ? (time % 1200000) / 300000 : Math.max(0, phases.indexOf(mode));
  const a = Math.floor(clock),
    b = (a + 1) % phases.length;
  const f = clock - a,
    blend = f * f * (3 - 2 * f);
  sky.lerpColors(skies[a], skies[b], blend);
  beam.lerpColors(beams[a], beams[b], blend);
  return { phase: phases[f < 0.5 ? a : b], power: powers[a] + (powers[b] - powers[a]) * blend };
}
