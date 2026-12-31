// Measure repeated attacks in 5 ms peak windows. Never infer tempo from a name.
export function estimate(samples, rate) {
  const step = Math.round(rate / 200);
  const peaks = [];
  let maximum = 0;
  for (let i = 0; i < samples.length; i += step) {
    let peak = 0;
    for (let j = i; j < Math.min(i + step, samples.length); j++) {
      peak = Math.max(peak, Math.abs(samples[j]));
    }
    peaks.push(peak);
    maximum = Math.max(maximum, peak);
  }
  const attacks = [];
  let envelope = 0;
  for (const [i, peak] of peaks.entries()) {
    if (peak > maximum * .12 && peak > envelope * 1.6 &&
        (!attacks.length || i - attacks.at(-1) > 30)) attacks.push(i);
    envelope = Math.max(peak, envelope * .94);
  }
  const gaps = attacks.slice(1).map((t, i) => t - attacks[i]);
  const typical = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  const regular = gaps.filter(g => Math.abs(g - typical) <= typical * .08);
  if (regular.length < 3 || regular.length < gaps.length * .55) return null;
  const mean = regular.reduce((a, b) => a + b) / regular.length;
  const bpm = Math.round(60 * rate / (step * mean));
  return bpm >= 40 && bpm <= 240 ? bpm : null;
}

export function compare(name, bpm) {
  const match = name.match(/(?:^|[^\d.])(\d{2,3}(?:\.\d+)?)\s*[-_ ]?bpm(?![a-z0-9])/i);
  if (!match) return 'No BPM tag in filename.';
  const tag = Number(match[1]);
  const note = Math.abs(tag - bpm) <= 1 ? 'matches' :
    Math.abs(tag - bpm / 2) <= 1 ? 'suggests half time' :
    Math.abs(tag - bpm * 2) <= 1 ? 'suggests double time' : 'differs from estimate';
  return `Filename: ${tag} BPM · ${note}.`;
}
