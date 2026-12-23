const test = require('node:test');
const assert = require('node:assert');
const Presets = require('../engine/presets');
const { VK, kind } = require('../engine/keys');
const { getIni, setIni } = require('../engine/tools');

test('every preset sends only inputs the runner knows', () => {
  const settings = Presets.defaultPresetSettings();
  for (const { id } of Presets.PRESETS) {
    const b = Presets.build(id, Presets.DEFAULT_BINDS, settings[id]);
    const steps = [...b.steps, ...b.releaseSteps];
    assert.ok(steps.length, id);
    for (const s of steps) {
      if (s.t === 'delay') assert.ok(s.ms >= 0, id);
      else assert.ok(kind(s.input) === 'mouse' || s.input in VK, `${id}: ${s.input}`);
    }
  }
});

test('drag edit lifts Select on release', () => {
  const b = Presets.build('dragEdit', Presets.DEFAULT_BINDS, Presets.defaultPresetSettings().dragEdit);
  assert.equal(b.mode, 'sustain');
  assert.deepEqual(b.releaseSteps[0], { t: 'press', input: 'Mouse1', action: 'up' });
});

test('ini edits touch only their own section', () => {
  const ini = '[A]\r\nk=1\r\n\r\n[B]\r\nk=2';
  const out = setIni(ini, '[B]', 'k', '9');
  assert.equal(getIni(out, '[A]', 'k'), '1');
  assert.equal(getIni(out, '[B]', 'k'), '9');
  assert.equal(getIni(setIni(out, '[C]', 'n', '5'), '[C]', 'n'), '5');
});
