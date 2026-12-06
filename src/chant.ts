/** Original six-syllable rendering of “Nam mô A Di Đà Phật”.
 * The source is a glottal pulse train passed through parallel vowel resonators.
 * Consonant transitions, breath, pitches and phrase timing are synthesized here.
 */
export function synthesizeChant(context: AudioContext) {
  const rate = 22050;
  const audio = context.createBuffer(1, Math.round(8 * rate), rate);
  const data = audio.getChannelData(0);
  const syllables = [
    { at: 0.16, length: 1.05, pitch: 130.81, end: 0.98, vowel: [740, 1190, 2450], onset: 'n', coda: 'm' },
    { at: 1.28, length: 1.02, pitch: 146.83, end: 1.0, vowel: [450, 900, 2300], onset: 'm', coda: '' },
    { at: 2.47, length: 0.95, pitch: 164.81, end: 1.0, vowel: [760, 1190, 2440], onset: '', coda: '' },
    { at: 3.51, length: 0.98, pitch: 146.83, end: 0.99, vowel: [300, 2160, 2900], onset: 'z', coda: '' },
    { at: 4.58, length: 1.2, pitch: 138.59, end: 0.89, vowel: [760, 1210, 2460], onset: 'd', coda: '' },
    { at: 5.95, length: 1.18, pitch: 130.81, end: 0.86, vowel: [520, 1440, 2450], onset: 'f', coda: 't' },
  ];
  let seed = 7;
  for (const syllable of syllables) {
    const size = Math.floor(syllable.length * rate);
    const memory = [
      [0, 0],
      [0, 0],
      [0, 0],
    ];
    const resonators = syllable.vowel.map((hz, i) => {
      const r = Math.exp((-Math.PI * [80, 108, 150][i]) / rate);
      return [2 * r * Math.cos((2 * Math.PI * hz) / rate), -r * r, (1 - r) * [1, 0.72, 0.38][i]];
    });
    let phase = 0;
    for (let i = 0; i < size; i++) {
      const t = i / rate,
        fraction = i / size;
      const f =
        syllable.pitch * (1 + (syllable.end - 1) * fraction + 0.006 * Math.sin(2 * Math.PI * 4.5 * t));
      phase = (phase + f / rate) % 1;
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const excitation = phase < 0.08 ? Math.sin((Math.PI * phase) / 0.08) : 0;
      let vowel = 0;
      resonators.forEach(([a, b, g], j) => {
        const m = memory[j];
        const y = excitation + a * m[0] + b * m[1];
        m[1] = m[0];
        m[0] = y;
        vowel += g * y;
      });
      const onset = Math.max(0, 1 - t / 0.19);
      const nasal = Math.max(
        syllable.onset === 'n' || syllable.onset === 'm' ? onset : 0,
        syllable.coda === 'm' ? Math.max(0, (fraction - 0.73) / 0.27) : 0,
      );
      const hiss = syllable.onset === 'f' || syllable.onset === 'z' ? onset : 0;
      const envelope = Math.min(1, t / 0.08, (syllable.length - t) / (syllable.coda === 't' ? 0.07 : 0.21));
      const sample =
        (vowel * (1 - 0.89 * nasal) + 0.14 * nasal * Math.sin(phase * Math.PI * 2)) * (1 - 0.75 * hiss) +
        hiss * noise * 0.04;
      data[Math.floor(syllable.at * rate) + i] = Math.tanh(sample * 1.55) * envelope * 0.67;
    }
  }
  return audio;
}
