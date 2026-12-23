// Shared input names. Keyboard names follow uiohook-napi's UiohookKey names.
const VK = {
  Backspace: 0x08, Tab: 0x09, Enter: 0x0d, Escape: 0x1b, Space: 0x20, CapsLock: 0x14,
  PageUp: 0x21, PageDown: 0x22, End: 0x23, Home: 0x24,
  ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28,
  Insert: 0x2d, Delete: 0x2e, PrintScreen: 0x2c, ScrollLock: 0x91, NumLock: 0x90,
  Shift: 0xa0, ShiftRight: 0xa1, Ctrl: 0xa2, CtrlRight: 0xa3, Alt: 0xa4, AltRight: 0xa5,
  Meta: 0x5b, MetaRight: 0x5c,
  Semicolon: 0xba, Equal: 0xbb, Comma: 0xbc, Minus: 0xbd, Period: 0xbe, Slash: 0xbf,
  Backquote: 0xc0, BracketLeft: 0xdb, Backslash: 0xdc, BracketRight: 0xdd, Quote: 0xde,
  NumpadMultiply: 0x6a, NumpadAdd: 0x6b, NumpadSubtract: 0x6d, NumpadDecimal: 0x6e, NumpadDivide: 0x6f
};
for (let i = 0; i < 26; i++) VK[String.fromCharCode(65 + i)] = 0x41 + i;
for (let i = 0; i < 10; i++) { VK[String(i)] = 0x30 + i; VK['Numpad' + i] = 0x60 + i; }
for (let i = 1; i <= 24; i++) VK['F' + i] = 0x6f + i;

// Keys that need KEYEVENTF_EXTENDEDKEY when sent as scan codes
const EXTENDED = new Set(['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'Insert', 'Delete', 'Home', 'End',
  'PageUp', 'PageDown', 'CtrlRight', 'AltRight', 'Meta', 'MetaRight', 'NumpadDivide', 'PrintScreen']);

const MOUSE = ['Mouse1', 'Mouse2', 'Mouse3', 'Mouse4', 'Mouse5', 'WheelUp', 'WheelDown'];
const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'LS', 'RS', 'Up', 'Down', 'Left', 'Right'].map(n => 'Pad' + n);

const LABEL = {
  Mouse1: 'Left click', Mouse2: 'Right click', Mouse3: 'Middle click', Mouse4: 'Mouse 4', Mouse5: 'Mouse 5',
  WheelUp: 'Wheel up', WheelDown: 'Wheel down', Space: 'Space', Ctrl: 'Ctrl', Shift: 'Shift', Alt: 'Alt'
};

function kind(name) {
  if (MOUSE.includes(name)) return 'mouse';
  if (name && name.startsWith('Pad')) return 'pad';
  return 'key';
}

module.exports = { VK, EXTENDED, MOUSE, PAD, LABEL, kind };
