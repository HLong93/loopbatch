import { estimate, compare } from './tempo.mjs';

const get = selector => document.querySelector(selector);
const picker = get('#file');
const player = get('audio');
const manual = get('#manual');
const status = get('#status');
const result = get('#result');

picker.onchange = async () => {
  const file = picker.files[0];
  if (!file) return;
  picker.value = '';
  player.pause();
  if (player.src) URL.revokeObjectURL(player.src);
  player.removeAttribute('src');
  player.load();
  get('section').hidden = true;
  result.textContent = '';
  get('#choices').replaceChildren();
  if (!file.size || file.size > 20_000_000) {
    status.textContent = 'Choose another file: use a non-empty loop up to 20 MB.';
    return;
  }
  picker.disabled = true;
  status.textContent = 'Checking locally…';
  try {
    const context = new OfflineAudioContext(1, 1, 22050);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration > 60) {
      status.textContent = 'Choose another loop, up to 60 seconds long.';
      return;
    }
    const bpm = estimate(buffer.getChannelData(0), buffer.sampleRate);
    player.src = URL.createObjectURL(file);
    status.textContent = file.name;
    get('#estimate').textContent = bpm ? `Estimated ${bpm} BPM` : 'No steady beat found';
    get('#comparison').textContent = bpm ? compare(file.name, bpm) : 'Listen and enter the tempo manually, or choose another loop.';
    manual.value = bpm ?? '';
    if (bpm) {
      for (const [label, value] of [['Half', bpm / 2], ['Estimate', bpm], ['Double', bpm * 2]]) {
        const button = document.createElement('button');
        button.textContent = `${label} · ${value}`;
        button.onclick = () => {
          manual.value = value;
          result.textContent = '';
        };
        get('#choices').append(button);
      }
    }
    get('section').hidden = false;
  } catch {
    status.textContent = 'Could not decode this audio. Choose another file or retry with a WAV.';
  } finally {
    picker.disabled = false;
  }
};
manual.oninput = () => { result.textContent = ''; };
get('#confirm').onclick = () => {
  if (manual.reportValidity()) result.textContent = `Reviewed: ${manual.valueAsNumber} BPM · this tab only`;
};
get('#batch').onclick = () => window.open('https://audiobpmcalculator.com/batch/', '_blank', 'noopener,noreferrer');
