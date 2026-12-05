'use strict';
/* SOLAR-X COMMAND CENTER v1.0
   ALL ROBOT DATA IS SIMULATED. Nothing here talks to real hardware yet.
   Sections: 1 Storage · 2 State · 3 Helpers · 4 Robot · 5 Assistant · 6 Rendering · 7 Settings · 8 Navigation · 9 Start */

/* ---------- 1. STORAGE (fails safely if localStorage is blocked) ---------- */
const STORE_PREFIX = 'solarx_';
const DEFAULTS = {
  settings: { robotName: 'SOLAR-X', theme: 'cyan', sound: true },
  robot: { action: 'IDLE', lastCommand: 'NONE', battery: 82 },
  log: [],
  chat: []
};
const clone = obj => JSON.parse(JSON.stringify(obj));

function load(name) {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + name);
    return raw ? JSON.parse(raw) : clone(DEFAULTS[name]);
  } catch (err) { return clone(DEFAULTS[name]); }
}
function save(name, value) {
  try { localStorage.setItem(STORE_PREFIX + name, JSON.stringify(value)); }
  catch (err) { console.warn('Could not save', name, err); }
}

/* ---------- 2. STATE ---------- */
let settings = { ...DEFAULTS.settings, ...load('settings') };
let robot = { ...DEFAULTS.robot, ...load('robot') };
let log = load('log');
let chat = load('chat');
if (!Array.isArray(log)) log = [];
if (!Array.isArray(chat)) chat = [];
const network = { bars: 3 };   // simulated Wi-Fi bars (1-4)
let chatBusy = false;

/* ---------- 3. HELPERS ---------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* Creates an element with plain text (textContent keeps user input safe). */
function h(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

let audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.frequency.value = 660; gain.gain.value = 0.04;
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.08);
  } catch (err) { /* sound is optional */ }
}

/* Shows a short pop-up message; plays a beep if sound is enabled. */
function toast(message, type = 'ok') {
  const node = h('div', 'toast ' + type, message);
  $('#toasts').append(node);
  setTimeout(() => node.remove(), 2800);
  if (settings.sound) beep();
}

/* Adds a record to Activity History (newest first, max 200). */
function logActivity(text, category) {
  log.unshift({ text, category, ts: Date.now() });
  log = log.slice(0, 200);
  save('log', log);
  renderLists();
}

/* ---------- 4. ROBOT (simulation only) ---------- */
const COMMANDS = {
  forward: ['FORWARD', 'Movement'],
  backward: ['BACKWARD', 'Movement'],
  left: ['TURNING LEFT', 'Movement'],
  right: ['TURNING RIGHT', 'Movement'],
  stop: ['IDLE', 'Stop']
};

/* FUTURE: replace the body with a fetch() to the ESP32 to drive real motors. */
function sendCommand(cmd) {
  const [action, category] = COMMANDS[cmd];
  robot.action = action;
  robot.lastCommand = cmd.toUpperCase();
  save('robot', robot);
  logActivity(`${cmd.toUpperCase()} command → robot action: ${action} (simulated)`, category);
  renderState();
  toast(cmd === 'stop' ? 'Robot stopped: IDLE' : 'Command sent: ' + action);
}

/* Simulated battery drain while moving and a fluctuating Wi-Fi signal. */
setInterval(() => {
  if (robot.action !== 'IDLE') robot.battery = Math.max(5, robot.battery - 1);
  network.bars = 2 + Math.floor(Math.random() * 3);
  save('robot', robot);
  renderState();
}, 6000);

/* ---------- 5. ASSISTANT (demo answers only) ---------- */
/* FUTURE: replace this function with a fetch() call to a real AI API.
   Send `text` plus `chat` history and return the reply as a string. */
async function getAssistantReply(text) {
  await new Promise(resolve => setTimeout(resolve, 700));
  const t = text.toLowerCase();
  const rules = [
    [/battery|charge|power/, `The simulated battery is at ${robot.battery}%. This is demo data. No real battery is connected yet.`],
    [/status|state|doing|action/, `${settings.robotName} is in Simulation mode. Current action: ${robot.action}. Last command: ${robot.lastCommand}. No real robot is connected.`],
    [/control|drive|move|button|stop|forward|turn/, 'Open Robot Control. Forward, Backward, Left and Right set a simulated action and Stop returns to IDLE. Nothing is sent to real motors in version 1.0.'],
    [/camera|video/, 'The camera is not connected. System Monitoring shows a placeholder until live streaming is added.'],
    [/wifi|wi-fi|network|esp32|controller/, 'The ESP32 controller is not connected yet. Wi-Fi values are simulated. A real ESP32 connection is planned for a future version.'],
    [/project|solar|about|what is|who/, 'SOLAR-X is a four-wheel robot powered partly by solar energy, with an ESP32 controller and a camera. This is the version 1.0 Command Center running on simulated data.'],
    [/\b(hello|hi|hey|help)\b/, 'Hello, Operator! Ask me about robot status, battery, controls, camera or the project.']
  ];
  const match = rules.find(([pattern]) => pattern.test(t));
  return match ? match[1] : 'I am a demo assistant with a few built-in answers. Try asking about status, battery, controls, camera or the project.';
}

async function sendChat() {
  const input = $('#chatInput');
  const text = input.value.trim();
  if (!text || chatBusy) return;
  chatBusy = true;
  input.value = '';
  chat.push({ role: 'user', text, ts: Date.now() });
  logActivity(`Assistant message: "${text.slice(0, 60)}"`, 'Assistant');
  renderChat();
  $('#typing').hidden = false;
  const reply = await getAssistantReply(text);
  $('#typing').hidden = true;
  chat.push({ role: 'assistant', text: reply, ts: Date.now() });
  chat = chat.slice(-100);
  save('chat', chat);
  renderChat();
  chatBusy = false;
}

/* ---------- 6. RENDERING ---------- */
const timeText = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/* Updates every value marked with data-bind, plus bars and the robot drawing. */
function renderState() {
  const bars = network.bars;
  const values = {
    robotName: settings.robotName,
    action: robot.action,
    lastCommand: robot.lastCommand,
    battery: robot.battery + '%',
    powerStatus: robot.battery > 20 ? 'Normal (simulated)' : 'Low (simulated)',
    wifiSignal: `${['Weak', 'Fair', 'Good', 'Excellent'][bars - 1]} · ${bars}/4 bars`
  };
  $$('[data-bind]').forEach(node => { node.textContent = values[node.dataset.bind] ?? ''; });
  $$('.bar i').forEach(node => node.style.setProperty('--w', robot.battery + '%'));
  $$('.wifi').forEach(wifi => [...wifi.children].forEach((bar, i) => bar.classList.toggle('on', i < bars)));
  $('.robot').dataset.moving = String(robot.action !== 'IDLE');
}

function fillList(listNode, items, emptyText) {
  listNode.replaceChildren();
  if (!items.length) { listNode.append(h('li', 'empty', emptyText)); return; }
  items.forEach(item => {
    const date = new Date(item.ts);
    const row = h('li', 'row');
    const main = h('div', 'grow');
    main.append(h('div', '', item.text), h('small', '', `${date.toLocaleDateString()} · ${timeText(item.ts)}`));
    row.append(main, h('span', 'tag ' + item.category.toLowerCase(), item.category));
    listNode.append(row);
  });
}

function renderLists() {
  fillList($('#recentList'), log.slice(0, 5), 'No activity yet. Try the Robot Control page.');
  fillList($('#historyList'), log, 'No activity recorded.');
  fillList($('#commandList'), log.filter(a => a.category === 'Movement' || a.category === 'Stop').slice(0, 8), 'No commands sent yet.');
}

function renderChat() {
  const box = $('#chatLog');
  box.replaceChildren();
  if (!chat.length) box.append(h('p', 'muted center', 'No messages yet. Ask about robot status, battery, controls or the project.'));
  chat.forEach(msg => {
    const bubble = h('div', 'msg ' + msg.role);
    bubble.append(h('b', '', msg.role === 'user' ? 'OPERATOR' : 'SOLAR-X DEMO AI'), h('p', '', msg.text), h('small', '', timeText(msg.ts)));
    box.append(bubble);
  });
  box.scrollTop = box.scrollHeight;
}

/* ---------- 7. SETTINGS ---------- */
function applyTheme() { document.documentElement.dataset.theme = settings.theme; }

function fillSettingsForm() {
  $('#setName').value = settings.robotName;
  $('#setTheme').value = settings.theme;
  $('#setSound').checked = settings.sound;
}

function saveSettings() {
  const name = $('#setName').value.trim();
  if (!name) { toast('Robot name cannot be empty.', 'bad'); return; }
  settings = { robotName: name.slice(0, 20), theme: $('#setTheme').value, sound: $('#setSound').checked };
  save('settings', settings);
  applyTheme();
  renderState();
  logActivity(`Settings saved: name ${settings.robotName}, theme ${settings.theme}, sound ${settings.sound ? 'on' : 'off'}`, 'Settings');
  toast('Settings saved');
}

function resetDemoData() {
  if (!confirm('Reset all demo data? Settings, history and chat will be erased.')) return;
  settings = clone(DEFAULTS.settings); robot = clone(DEFAULTS.robot); log = []; chat = [];
  ['settings', 'robot', 'log', 'chat'].forEach(key => save(key, { settings, robot, log, chat }[key]));
  applyTheme(); fillSettingsForm(); renderState(); renderChat();
  logActivity('Demo data was reset', 'System');
  toast('Demo data reset');
}

/* ---------- 8. NAVIGATION (hash-based, no page reloads) ---------- */
const TITLES = { dashboard: 'Dashboard', control: 'Robot Control', assistant: 'AI Assistant', history: 'Activity History', monitoring: 'System Monitoring', settings: 'Settings' };

function route() {
  const page = TITLES[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  $$('.page').forEach(section => { section.hidden = section.id !== 'page-' + page; });
  $$('.nav a').forEach(link => {
    if (link.hash === '#' + page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('#pageTitle').textContent = TITLES[page];
  document.title = TITLES[page] + ' · SOLAR-X COMMAND CENTER';
  if (page === 'assistant') renderChat();
}

/* ---------- 9. START ---------- */
function init() {
  applyTheme();
  fillSettingsForm();
  if (!log.length) logActivity('SOLAR-X Command Center started in demo mode', 'System');
  renderState();
  renderLists();
  renderChat();

  $$('[data-cmd]').forEach(btn => btn.addEventListener('click', () => sendCommand(btn.dataset.cmd)));
  $('#sendBtn').addEventListener('click', sendChat);
  $('#chatInput').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });
  $('#clearChat').addEventListener('click', () => { chat = []; save('chat', chat); renderChat(); toast('Conversation cleared'); });
  $('#clearHistory').addEventListener('click', () => {
    if (!log.length) { toast('History is already empty.'); return; }
    if (!confirm('Delete all activity history? This cannot be undone.')) return;
    log = []; save('log', log); renderLists(); toast('Activity history cleared');
  });
  $('#saveSettings').addEventListener('click', saveSettings);
  $('#resetData').addEventListener('click', resetDemoData);
  window.addEventListener('hashchange', route);
  route();
}
init();
