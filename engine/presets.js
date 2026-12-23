// Fortnite presets. Each preset turns your game binds + preset settings into a step sequence.
// Loaded by main (require) and by the renderer (<script>).
(function (root) {
  const PRESETS = [
    { id: 'doubleEdit', name: 'Double edit', icon: 'copy', desc: 'Run two edits per tap. Hold repeats the pair until you release.', trigger: '5', playback: 'hold', actions: ['edit', 'select', 'confirm'] },
    { id: 'resetEdit', name: 'Reset edit', icon: 'reset', desc: 'Open edit, reset the tile and confirm in one press.', trigger: '6', playback: 'once', actions: ['edit', 'reset', 'confirm'] },
    { id: 'pickUp', name: 'Fast loot', icon: 'down', desc: 'Spams interact while held so loot is picked up the moment it is in range.', trigger: '7', playback: 'hold', actions: ['use'] },
    { id: 'buildPullout', name: 'Build pullout', icon: 'up', desc: 'Pulls out walls and places one instantly.', trigger: '8', playback: 'once', actions: ['wall', 'place'] },
    { id: 'dragEdit', name: 'Drag edit', icon: 'mouse', desc: 'Your Edit key passes through. Near holds Select until you release it.', trigger: 'E', playback: 'hold', actions: ['edit', 'select'] },
    { id: 'pickaxePullout', name: 'Pickaxe pullout', icon: 'bolt', desc: 'Swaps to pickaxe straight from build mode.', trigger: '9', playback: 'once', actions: ['pickaxe'] },
    { id: 'normalEdit', name: 'Normal edit', icon: 'pen', desc: 'Edit, select and confirm as one action.', trigger: '0', playback: 'once', actions: ['edit', 'select', 'confirm'] },
    { id: 'elevator90s', name: 'Elevator 90s', icon: 'up', desc: 'Jump, floor and stairs under you on a loop while held.', trigger: 'X', playback: 'hold', actions: ['jump', 'floor', 'stairs', 'place'] },
    { id: 'instantBuild', name: 'Instant build', icon: 'grid', desc: 'Press a build key and Near places it right away. Hold to keep placing.', trigger: null, playback: 'once', actions: ['wall', 'floor', 'stairs', 'cone', 'place'] },
    { id: 'wallRetake', name: 'Wall retake', icon: 'reset', desc: 'Holds wall and keeps placing, so a broken wall is replaced instantly.', trigger: 'T', playback: 'hold', actions: ['wall', 'place'] },
    { id: 'prefire', name: 'Prefire', icon: 'bolt', desc: 'Swaps to your weapon and fires the moment it is out. Hold to keep firing.', trigger: 'V', playback: 'once', actions: ['fire'] },
    { id: 'painMantle', name: 'Pain mantle', icon: 'arrow', desc: 'Jump into a crouch-cancel mantle with tight timing.', trigger: 'Z', playback: 'once', actions: ['jump', 'crouch'] }
  ];

  const DEFAULT_BINDS = {
    edit: 'E', select: 'Mouse1', confirm: 'E', reset: 'Mouse2', use: 'G', pickaxe: 'F',
    wall: 'Q', floor: 'Mouse5', stairs: 'Mouse4', cone: 'Shift', place: 'Mouse1', jump: 'Space', crouch: 'Ctrl', fire: 'Mouse1'
  };
  const ACTION_LABEL = { edit: 'Edit', select: 'Select', confirm: 'Confirm', reset: 'Reset', use: 'Use / interact', pickaxe: 'Pickaxe', wall: 'Wall', floor: 'Floor', stairs: 'Stairs', cone: 'Cone', place: 'Place build', jump: 'Jump', crouch: 'Crouch', fire: 'Fire' };

  function defaultPresetSettings() {
    const o = {};
    for (const p of PRESETS) o[p.id] = { selected: p.id === 'doubleEdit' || p.id === 'dragEdit', trigger: p.trigger, playback: p.playback, buttonHold: 5, repeatGap: 6, confirmOnRelease: false, customSteps: null };
    Object.assign(o.prefire, { weaponKey: '3', swapDelay: 30, shots: 1, shotGap: 40 });
    Object.assign(o.instantBuild, { instantDelay: 4, pieces: { wall: true, floor: true, stairs: true, cone: true } });
    Object.assign(o.dragEdit, { responseDelay: 9, pullShotgun: false, shotgunKey: '3', sprintAfter: true, sprintKey: 'Ctrl' });
    return o;
  }

  // returns { steps, releaseSteps } – or { multi: [{ trigger, steps, mode }] } for presets with one trigger per build key
  function build(id, b, s) {
    if (id === 'instantBuild') {
      const multi = [];
      for (const piece of ['wall', 'floor', 'stairs', 'cone']) {
        if (!(s.pieces || {})[piece] || !b[piece] || b[piece] === b.place) continue;
        multi.push({ trigger: b[piece], steps: [{ t: 'delay', ms: s.instantDelay ?? 4 }, { t: 'press', input: b.place, action: 'tap', hold: s.buttonHold }], mode: s.playback === 'tap' ? 'once' : s.playback });
      }
      return { multi, steps: multi[0] ? multi[0].steps : [], releaseSteps: [] };
    }
    const h = s.buttonHold;
    const tap = (a) => ({ t: 'press', input: b[a], action: 'tap', hold: h });
    const down = (a) => ({ t: 'press', input: b[a], action: 'down' });
    const up = (a) => ({ t: 'press', input: b[a], action: 'up' });
    const d = (ms) => ({ t: 'delay', ms });
    const gap = () => d(h);
    let steps = [], release = [];
    switch (id) {
      case 'doubleEdit': steps = [tap('edit'), gap(), tap('select'), gap(), tap('confirm'), gap(), tap('edit'), gap(), tap('select')]; release = [gap(), tap('confirm')]; break;
      case 'resetEdit': steps = [tap('edit'), gap(), tap('reset')]; release = [gap(), tap('confirm')]; break;
      case 'pickUp': steps = [tap('use')]; break;
      case 'buildPullout': steps = [tap('wall'), gap(), tap('place')]; break;
      case 'dragEdit': {
        // Edit passes through when the trigger is the Edit key itself; otherwise Near presses Edit first.
        const pass = s.trigger === b.edit;
        steps = (pass ? [] : [tap('edit')]).concat([d(s.responseDelay ?? 9), down('select')]);
        release = [up('select')];
        if (s.pullShotgun && s.shotgunKey) release.push(d(h), { t: 'press', input: s.shotgunKey, action: 'tap', hold: h });
        if (s.sprintAfter && s.sprintKey) release.push(d(h), { t: 'press', input: s.sprintKey, action: 'tap', hold: h });
        break;
      }
      case 'pickaxePullout': steps = [tap('pickaxe')]; break;
      case 'normalEdit': steps = [tap('edit'), gap(), tap('select')]; release = [gap(), tap('confirm')]; break;
      case 'elevator90s': steps = [tap('jump'), gap(), tap('floor'), tap('place'), gap(), tap('stairs'), tap('place')]; break;
      case 'wallRetake': steps = [tap('wall'), gap(), tap('place')]; break;
      case 'prefire': {
        steps = [];
        if (s.weaponKey) steps.push({ t: 'press', input: s.weaponKey, action: 'tap', hold: h }, d(s.swapDelay ?? 30));
        if (s.playback === 'hold') { steps.push(tap('fire')); return { steps, releaseSteps: [], gap: s.shotGap ?? 40 }; } // keeps firing while held
        for (let i = 0; i < Math.max(1, s.shots || 1); i++) { if (i) steps.push(d(s.shotGap ?? 40)); steps.push(tap('fire')); }
        break;
      }
      case 'painMantle': steps = [tap('jump'), d(35), tap('crouch'), d(20), tap('jump')]; break;
    }
    if (s.customSteps) return { steps: s.customSteps, releaseSteps: [] };
    // drag edit always confirms on release; others only if the option is on and playback is hold
    if (id === 'dragEdit' && s.playback === 'hold') return { steps, releaseSteps: release, mode: 'sustain' };
    if ((s.confirmOnRelease && s.playback === 'hold')) return { steps, releaseSteps: release };
    return { steps: steps.concat(release), releaseSteps: [] };
  }

  const api = { PRESETS, DEFAULT_BINDS, ACTION_LABEL, defaultPresetSettings, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NearPresets = api;
})(this);
