import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { VOICE_TAG_NAMES, stripVoiceTags } from '../src/channels/voice-tags.js';

test('yazili metinde ses etiketi kalmaz; koseli parantezli gercek metne dokunulmaz', () => {
  assert.equal(stripVoiceTags('Rica ederim, iyi ki işine yaradı. [smiles] Doktor nasıl geçti?'), 'Rica ederim, iyi ki işine yaradı. Doktor nasıl geçti?');
  assert.equal(stripVoiceTags('[clears throat] Selam [grins].'), 'Selam.');
  for (const t of ['Bkz. [1] ve [link]', '[Not] yarın', 'dizi[i]', '[x] süt al', '[ ] ekmek al']) assert.equal(stripVoiceTags(t), t);
});

test('panelin etiket listesi sunucununkiyle ayni', () => {
  const m = /const VOICE_TAG = \/\\\[\(\?:(.*?)\)\\\]\/gi/.exec(fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8'));
  assert.deepEqual(m[1].split('|').sort(), [...VOICE_TAG_NAMES].sort());
});
