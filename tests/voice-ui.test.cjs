const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('static/app.js', 'utf8').replace(/\r\n/g, '\n');
const section = (start, end) => {
  const a = source.indexOf(start), b = source.indexOf(end, a);
  assert.ok(a >= 0 && b > a, `Missing source section: ${start} ... ${end}`);
  return source.slice(a, b);
};

function speakerContext(tts = true) {
  const spoken = [], played = [];
  const synthesis = {
    speak(u) { spoken.push(u.text); u.onstart?.(); setImmediate(() => u.onend?.()); },
    cancel() {},
  };
  const context = vm.createContext({
    state: { tts }, fallbackVoice: null,
    window: { speechSynthesis: synthesis }, speechSynthesis: synthesis,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speaking: { count: 0, start() { this.count++; }, end() { this.count--; } },
    synthesize: () => Promise.reject(new Error('TTS unavailable')),
    report() {}, cleanForSpeech: s => s.trim(), sleep: async () => {}, sfx: { notice: () => false },
    audio: { play: async buffer => played.push(buffer), stop() {} }, performance,
  });
  vm.runInContext(section('class SentenceSpeaker {', 'function stopSpeaking()') + '\nthis.Speaker = SentenceSpeaker;', context);
  return { context, spoken, played };
}

test('failed server speech falls back sentence by sentence in order', async () => {
  const { context, spoken } = speakerContext();
  const speaker = new context.Speaker({ chime: false });
  speaker.push('Hello owner. How are you?'); speaker.end();
  await speaker.finished;
  assert.deepEqual(spoken, ['Hello owner.', 'How are you?']);
  assert.equal(context.speaking.count, 0);
});

test('failed audio playback also uses the browser voice', async () => {
  const { context, spoken } = speakerContext();
  context.synthesize = async () => ({});
  context.audio.play = async () => { throw new Error('playback failed'); };
  const speaker = new context.Speaker({ chime: false });
  speaker.push('Hello.'); speaker.end();
  await speaker.finished;
  assert.deepEqual(spoken, ['Hello.']);
});

test('cancelling a pending voice prevents late playback', async () => {
  const { context, spoken, played } = speakerContext();
  let deliver;
  context.synthesize = () => new Promise(resolve => { deliver = resolve; });
  const speaker = new context.Speaker();
  speaker.push('Hello.'); speaker.end(); speaker.cancel(); deliver({});
  await speaker.queue;
  assert.deepEqual(spoken, []); assert.deepEqual(played, []);
});

test('cancelling browser speech releases speaking state even without a browser cancellation event', async () => {
  const { context } = speakerContext(false);
  context.speechSynthesis.speak = u => { u.onstart(); };
  const speaker = new context.Speaker({ chime: false });
  speaker.push('Hello.'); speaker.end();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(context.speaking.count, 1);
  speaker.cancel();
  await speaker.queue;
  assert.equal(context.speaking.count, 0);
});

function replyContext(events) {
  const { context, spoken } = speakerContext(false);
  const requests = [], modes = [], statuses = [], displays = [];
  Object.assign(context.state, { history: [], busy: false, web: true, prefer: 'groq' });
  Object.assign(context, {
    els: { model: { value: 'auto' }, mic: {}, liveBtn: {}, stopVoice: {}, voiceState: {} },
    orb: { setMode: mode => modes.push(mode) }, wake: { enabled: true },
    hud: { begin: () => 1, show: content => displays.push(content), status() {}, error() {} },
    report: (event, data) => { if (event === "voice-state") statuses.push(data.text); },
    addressWord: () => 'Sir', AbortController, TextDecoder,
    stopSpeaking() { context.state.speaker?.cancel(); context.state.speaker = null; },
    fetch: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      // A streamed event can span arbitrary byte boundaries, including inside UTF-8.
      const data = Buffer.from(events.map(e => JSON.stringify(e)).join('\n'));
      let index = 0;
      return { ok: true, body: { getReader: () => ({ read: async () => index < data.length
        ? { value: data.subarray(index, ++index), done: false } : { done: true } }) } };
    },
  });
  vm.runInContext(section('function setVoiceState(', '/* ---------- "Hey Axis"') +
    '\nthis.ask = ask; this.stop = stopGeneration;', context);
  return { context, spoken, requests, modes, statuses, displays };
}

test('background requests accept HUD verbs immediately after Axis', () => {
  const context = vm.createContext({});
  vm.runInContext(section('const GREETING_RE =', 'const wake =') + '\nthis.match = matchWake;', context);
  for (const command of ['hide the display', 'display the forecast', 'clear the screen', 'dismiss this panel', 'visualize the result', 'put that on screen']) {
    assert.equal(context.match('Axis ' + command).rest, command);
  }
});

test('Axis wakes by name while mentions, coordinate axes, and the old name stay asleep', () => {
  const context = vm.createContext({});
  vm.runInContext(section('const GREETING_RE =', 'const wake =') + '\nthis.match = matchWake;', context);
  for (const phrase of ['Axis', 'Hey Axis', 'AXIS!', 'Axis Axis', 'Hey Ax-is']) {
    assert.equal(context.match(phrase)?.rest, '', phrase);
  }
  for (const phrase of ['Axis, open Chrome', 'Hey Axis, open Chrome', 'open Chrome, Axis', 'open Chrome Axis please']) {
    assert.match(context.match(phrase)?.rest, /^open Chrome/, phrase);
  }
  for (const phrase of ['Nexa', 'Hey Nexa', 'I read about Axis today', 'rotate around the axis',
    'show the x-axis', 'plot the y-axis', 'axis of symmetry']) {
    assert.equal(context.match(phrase), null, phrase);
  }
});

test('voice replies stream directly to speech and retain context for follow-ups', async () => {
  const { context, spoken, requests, modes } = replyContext([
    { status: 'Searching the web' }, { sources: [{ title: 'Example' }] }, { brain: 'Groq' },
    { t: 'Hello, Sir. ' }, { t: 'Enjoy your café.' },
  ]);
  const statuses = [];
  assert.equal(await context.ask(' Hello ', { onStatus: text => statuses.push(text) }),
    'Hello, Sir. Enjoy your café.');
  assert.deepEqual(spoken, ['Hello, Sir.', 'Enjoy your café.']);
  assert.deepEqual(statuses, ['Searching the web']);
  assert.equal(requests[0].body.voice, true);
  assert.deepEqual(requests[0].body.messages, [{ role: 'user', content: 'Hello' }]);
  assert.equal(context.state.history[1].role, 'assistant');
  assert.equal(context.state.busy, false);
  assert.equal(modes.at(-1), 'listening');
  await context.ask('And tomorrow?');
  assert.equal(requests[1].body.messages.length, 3);
});

test('provider errors are spoken without retaining an unanswered turn', async () => {
  const { context, spoken, statuses } = replyContext([{ error: 'The model is unavailable. Try again.' }]);
  const errors = [];
  assert.equal(await context.ask('Hello', { onError: text => errors.push(text) }), '');
  assert.equal(errors.length, 1);
  assert.equal(spoken.join(' '), errors[0]);
  assert.equal(statuses.at(-1), errors[0]);
  assert.equal(context.state.history.length, 0);
  assert.equal(context.state.busy, false);
});

test('private notifications are spoken without entering AI history or speech logs', async () => {
  const { context, spoken, requests } = replyContext([{ private: true }, { t: 'Private reminder.' }]);
  const logged = [];
  context.report = (...args) => logged.push(args);
  vm.runInContext(section('function reportSpeech(', '/**\n * mode "wake"') + '\nthis.logSpeech = reportSpeech;', context);
  await context.ask('Read my notifications', { onSpeaking: text => context.logSpeech('', text) });
  assert.deepEqual(spoken, ['Private reminder.']);
  assert.equal(context.state.history.length, 0);
  assert.equal(logged.some(([event]) => event === 'speech'), false);
  await context.ask('Hello');
  assert.deepEqual(requests[1].body.messages, [{ role: 'user', content: 'Hello' }]);
});

test('screen payloads cannot open the display during ordinary conversation', async () => {
  const { context, displays, requests } = replyContext([{ display: { content: '# Private panel' } }, { t: 'Hello.' }]);
  await context.ask('How are you?');
  assert.equal(requests[0].body.display, false);
  assert.deepEqual(displays, []);
});

test('explicit display keeps rich content on screen and only speaks the casual summary', async () => {
  const content = '# Comparison\n| A | B |\n|---|---|\n| 1 | 2 |';
  const { context, displays, spoken, requests } = replyContext([
    { display: { content } }, { t: 'Yep, here is the comparison.' },
  ]);
  await context.ask('Show me a comparison', { display: true });
  assert.equal(requests[0].body.display, true);
  assert.deepEqual(displays, [content]);
  assert.deepEqual(spoken, ['Yep, here is the comparison.']);
  assert.equal(context.state.history[1].content, content);
});

test('interrupting a spoken reply releases the next voice turn and cancels playback', async () => {
  const { context } = replyContext([{ t: 'Hello. How are you?' }]);
  context.speechSynthesis.speak = u => { u.onstart(); };
  const pending = context.ask('Hello');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(context.state.busy, true);
  context.stop();
  await pending;
  assert.equal(context.state.busy, false);
  assert.equal(context.speaking.count, 0);
});

test('an unavailable server gives a spoken recovery instruction', async () => {
  const { context, spoken } = replyContext([]);
  context.fetch = async () => { throw new Error('connection refused'); };
  await context.ask('Hello');
  assert.match(spoken.join(' '), /Check that it's running and try again/);
  assert.equal(context.state.busy, false);
  assert.equal(context.state.history.length, 0);
});

test('Axis replaces a saved female voice with a male voice, including against an older server default', async () => {
  const voices = [
    { id: 'en_GB-alan-medium', label: 'Alan · male, calm (UK)' },
    { id: 'en_GB-cori-high', label: 'Cori · female, soft (UK)' },
    { id: 'en_US-ryan-medium', label: 'Ryan · male (US)' },
  ];
  for (const [saved, serverDefault, expected] of [
    ['en_GB-cori-high', 'en_GB-alan-medium', 'en_US-ryan-medium'],
    ['en_GB-cori-high', 'en_GB-cori-high', 'en_US-ryan-medium'],
    ['en_GB-alan-medium', 'en_GB-alan-medium', 'en_US-ryan-medium'],
    ['en_US-ryan-medium', 'en_GB-alan-medium', 'en_US-ryan-medium'],
  ]) {
    const preferences = [];
    const context = vm.createContext({
      state: { voice: saved }, savePref: (key, value) => preferences.push([key, value]),
      fetch: async () => ({ json: async () => ({ voices, default: serverDefault }) }),
    });
    await vm.runInContext(section('async function loadVoices()', '/* Owner enrollment') + '\nloadVoices();', context);
    assert.equal(context.state.voice, expected);
    assert.deepEqual(preferences, [['voiceNexa', expected]]);
  }
});

test('browser fallback prefers an installed male voice and excludes remote voices', () => {
  const voices = [
    { name: 'Microsoft Zira', lang: 'en-US', localService: true },
    { name: 'George Online', lang: 'en-GB', localService: false },
    { name: 'Microsoft David', lang: 'en-US', localService: true },
  ];
  const synthesis = { getVoices: () => voices, addEventListener() {} };
  const context = vm.createContext({ window: { speechSynthesis: synthesis }, speechSynthesis: synthesis });
  vm.runInContext(section('let fallbackVoice = null;', 'function cleanForSpeech(') + '\nthis.selected = fallbackVoice;', context);
  assert.equal(context.selected.name, 'Microsoft David');
});

async function bootApp(enrolled = false, address = '', required = true) {
  const html = fs.readFileSync('static/index.html', 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const events = new Map();
  const elements = Object.fromEntries(ids.map(id => [id, {
    getContext: () => ({}),
    getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 600, width: 600, height: 600 }),
    addEventListener: (type, callback) => events.set(`${id}:${type}`, callback),
    classList: { toggle() {} }, hidden: id === 'hud', dataset: {},
  }]));
  const context = vm.createContext({
    document: {
      getElementById: id => { assert.ok(elements[id], `Missing element ${id}`); return elements[id]; },
      addEventListener: (type, callback) => events.set(`document:${type}`, callback),
    },
    window: { devicePixelRatio: 1 }, navigator: { userAgent: 'test' },
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false }), ResizeObserver: class { observe() {} },
    performance, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    fetch: async url => ({ json: async () => url === '/api/status'
      ? { tts_ready: false, owner: { enrolled, required }, ollama: false, memory: { address } }
      : { voices: [], default: '' } }),
  });
  vm.runInContext(fs.readFileSync('static/hud.js', 'utf8'), context);
  vm.runInContext(source, context);
  vm.runInContext('mic.open = async () => {}; sfx.summon = () => {}; sfx.analyze = () => {}; sfx.heard = () => {};', context);
  await vm.runInContext('initialized', context);
  await new Promise(resolve => setImmediate(resolve));
  return { context, elements, events };
}

test('the complete app boots with the HUD hidden and the orb centered', async () => {
  const { context, elements, events } = await bootApp();
  assert.equal(elements.hud.hidden, true);
  assert.equal(vm.runInContext('hud.open', context), false);
  assert.ok(events.has('orb:click'));
  assert.equal(vm.runInContext('orb.running', context), true);
  assert.equal(vm.runInContext('wake.enabled', context), true);
  assert.equal(vm.runInContext('session.on', context), false);
  assert.equal(/<textarea|id="settings"|id="composer"/.test(fs.readFileSync('static/index.html', 'utf8')), false);
});

test('an enrolled app waits for his name without requiring a click', async () => {
  const { context } = await bootApp(true);
  assert.equal(vm.runInContext('session.on', context), false);
  assert.equal(vm.runInContext('wake.running', context), true);
  assert.equal(vm.runInContext('mic.listeners.size', context), 1);
  vm.runInContext('endSession();', context);
  await vm.runInContext('refreshStatus()', context);
  assert.equal(vm.runInContext('session.on', context), false);
});

test('natural mode listens and accepts an orb tap without requiring a voice profile', async () => {
  const { context, events } = await bootApp(false, '', false);
  assert.equal(vm.runInContext('wake.running', context), true);
  assert.equal(vm.runInContext('requireOwner()', context), true);
  events.get('orb:click')({});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(vm.runInContext('session.on', context), true);
  assert.equal(vm.runInContext('ownerEnrollment.active', context), false);
});

test('the saved profile title is used when he acknowledges a wake call', async () => {
  const { context } = await bootApp(true, 'Sir');
  context.spoken = [];
  await vm.runInContext('state.tts = true; sayLine = async text => spoken.push(text); acknowledge(() => true);', context);
  assert.deepEqual(context.spoken, ['Yes, Sir?']);
});

test('the current profile title overrides an older automatic pitch-based title preference', async () => {
  const context = vm.createContext({
    state: { address: 'auto' }, ownerEnrollment: { active: false }, wake: { enabled: false },
    voiceAllowed: () => false, loadPref: () => 'auto', report() {},
    setTimeout: () => 1, clearTimeout() {},
    fetch: async () => ({ json: async () => ({ tts_ready: false, memory: { address: 'Sir' }, owner: { enrolled: false } }) }),
  });
  await vm.runInContext(section('let statusTimer =', '/* ---------- How') + '\nrefreshStatus();', context);
  assert.equal(context.state.address, 'Sir');
});

test('goodbye and Escape return an awake conversation to wake-only mode', async () => {
  for (const stop of ['goodbye', 'Escape']) {
    const { context, events } = await bootApp(true);
    vm.runInContext('void startSession("live");', context);
    await new Promise(resolve => setImmediate(resolve));
    vm.runInContext('sayLine = async () => {};', context);
    if (stop === 'goodbye') await vm.runInContext('handleRequest("goodbye", () => session.on)', context);
    else events.get('document:keydown')({ key: 'Escape' });
    await new Promise(resolve => setImmediate(resolve));
    await vm.runInContext('refreshStatus()', context);
    assert.equal(vm.runInContext('session.on', context), false);
    assert.equal(vm.runInContext('wake.enabled && wake.running', context), true);
  }
});

function enrollmentContext(record) {
  const requests = [], spoken = [], sessions = [];
  const context = vm.createContext({
    state: { owner: { enrolled: false, ready: false } },
    wake: { enabled: true, generation: 0 }, orb: { setLevel() {} },
    endSession() {}, stopSpeaking() {}, wakeLoop() {}, setOrb() {}, report() {},
    startSession: async mode => sessions.push(mode),
    sayLine: async text => spoken.push(text),
    Listener: class {
      constructor() { this.result = record ? record(context) : Promise.resolve(new Int16Array(64000)); }
      cancel() {}
    },
    btoa: value => Buffer.from(value, 'binary').toString('base64'),
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ enrolled: url.endsWith('/enroll'), ready: true }) };
    },
  });
  vm.runInContext(section('const OWNER_PROMPT =', 'async function activateOrb(') +
    '\nthis.enroll = enrollOwner; this.cancel = cancelEnrollment; this.enrollment = ownerEnrollment;', context);
  return { context, requests, spoken, sessions };
}

test('spoken setup records one sentence and discards it after saving', async () => {
  const { context, requests, spoken, sessions } = enrollmentContext();
  await context.enroll();
  assert.equal(requests.length, 2);
  assert.equal(JSON.parse(requests[1].options.body).samples.length, 1);
  assert.equal(context.state.owner.enrolled, true);
  assert.equal(context.enrollment.samples.length, 0);
  assert.equal(context.enrollment.active, false);
  assert.equal(spoken.filter(text => text.startsWith('Repeat this once, then pause.')).length, 1);
  assert.equal(spoken.length, 2); // one prompt, one confirmation
  assert.deepEqual(sessions, []);
});

test('enrollment does not record or prompt again for an existing profile', async () => {
  const { context, requests, spoken } = enrollmentContext();
  context.state.owner.enrolled = true;
  await context.enroll();
  assert.equal(requests.length, 0);
  assert.equal(spoken.length, 0);
});

test('explicit voice recalibration replaces only a successfully recorded profile', async () => {
  const { context, requests, spoken } = enrollmentContext();
  context.state.owner.enrolled = true;
  await context.enroll(true);
  assert.equal(requests.length, 2);
  assert.equal(context.state.owner.enrolled, true);
  assert.equal(spoken.length, 2);
  const failed = enrollmentContext(() => Promise.resolve(null));
  failed.context.state.owner.enrolled = true;
  await failed.context.enroll(true);
  assert.equal(failed.requests.length, 1);
  assert.equal(failed.context.state.owner.enrolled, true);
});

test('failed or incomplete setup never saves a profile and can be retried', async () => {
  const incomplete = new Int16Array(64000);
  incomplete.truncated = true;
  for (const pcm of [null, new Int16Array(16000), incomplete]) {
    const { context, requests, spoken } = enrollmentContext(() => Promise.resolve(pcm));
    await context.enroll();
    assert.equal(requests.length, 1);
    assert.equal(context.state.owner.enrolled, false);
    assert.equal(context.enrollment.active, false);
    assert.equal(context.enrollment.samples.length, 0);
    assert.match(spoken.at(-1), /Tap the orb to try again/);
  }
});

test('cancelling spoken enrollment cannot save a late recording', async () => {
  let deliver;
  const { context, requests } = enrollmentContext(() => new Promise(resolve => { deliver = resolve; }));
  const pending = context.enroll();
  await new Promise(resolve => setImmediate(resolve));
  context.cancel();
  deliver(new Int16Array(64000));
  await pending;
  assert.equal(requests.length, 1);
  assert.equal(context.state.owner.enrolled, false);
  assert.equal(context.enrollment.samples.length, 0);
});

function wakeContext(heard) {
  const sessions = [];
  const context = vm.createContext({
    state: { hearing: 'accurate' }, session: { on: false }, ownerEnrollment: { active: false },
    performance, noteVoice() {}, report() {}, sfx: { heard() {} },
    transcribe: async () => heard,
    startSession: async (mode, options) => sessions.push({ mode, ...options }),
  });
  vm.runInContext(section('const GREETING_RE =', 'const wake =') +
    section('const wake =', '/** Two recordings as one,') +
    section('async function checkWakePhrase(', '/* ---------- Voice session:') +
    '\nwake.enabled = true; this.check = checkWakePhrase; this.wake = wake;', context);
  return { context, sessions };
}

test('a verified name call wakes a session that listens for a separate request', async () => {
  const { context, sessions } = wakeContext({ text: 'Axis', owner: 'matched' });
  await context.check(new Int16Array(32000));
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].mode, 'wake');
  assert.equal(sessions[0].command, '');
  assert.equal(context.wake.checking, 0);
});

test('an unverified voice cannot wake a session even if a name appears in the response', async () => {
  for (const owner of ['not_owner', 'not_enrolled', 'too_short', 'unavailable']) {
    const { context, sessions } = wakeContext({ text: 'Axis, open YouTube', owner });
    await context.check(new Int16Array(32000));
    assert.equal(sessions.length, 0);
  }
});

test('natural mode wakes on his name and omits unrelated speech from logs', async () => {
  const awake = wakeContext({ text: 'Hey Axis, open Chrome', owner: 'not_required' });
  await awake.context.check(new Int16Array(16000));
  assert.equal(awake.sessions[0].command, 'open Chrome');
  const idle = wakeContext({ text: 'unrelated background conversation', owner: 'not_required' });
  const logs = [];
  idle.context.report = (event, data) => logs.push(data);
  await idle.context.check(new Int16Array(16000));
  assert.equal(idle.sessions.length, 0);
  assert.equal(logs.some(data => data.text), false);
});

test('a short name-only call can wake her but cannot carry an unverified command', async () => {
  const { context, sessions } = wakeContext({ text: 'Hey Axis', owner: 'too_short', wakeOnly: true });
  await context.check(new Int16Array(16000));
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].command, '');
  const rejected = wakeContext({ text: 'Axis open YouTube', owner: 'too_short', wakeOnly: true });
  await rejected.context.check(new Int16Array(16000));
  assert.equal(rejected.sessions.length, 0);
});

test('automatic and voice-woken conversations accept follow-ups until goodbye', async () => {
  for (const [mode, command] of [['live', ''], ['wake', 'What time is it?'], ['wake', '']]) {
    const requests = ['And tomorrow?', 'goodbye'], handled = [], idleLimits = [];
    let acknowledgements = 0;
    const context = vm.createContext({
      session: { on: false, id: 0 }, state: { busy: false, hearing: 'accurate' },
      ownerEnrollment: { active: false }, wake: {}, requireOwner: () => true,
      stopGeneration() {}, orb: { pulse() {} }, sfx: { summon() {} },
      setOrb() {}, reportSpeech() {}, report() {},
      acknowledge: async () => acknowledgements++,
      listenForRequest: async (alive, limit) => {
        idleLimits.push(limit);
        assert.ok(requests.length, 'Conversation must stop after goodbye');
        return requests.shift();
      },
      handleRequest: async request => {
        handled.push(request);
        if (request === 'goodbye') { context.session.on = false; context.session.id++; }
      },
      endSession() { context.session.on = false; context.session.id++; },
    });
    vm.runInContext(section('async function startSession(', '/** A rejected accurate reading') + '\nthis.start = startSession;', context);
    await context.start(mode, { command });
    assert.deepEqual(handled, command ? [command, 'And tomorrow?', 'goodbye'] : ['And tomorrow?', 'goodbye']);
    assert.equal(acknowledgements, mode === 'wake' && !command ? 1 : 0);
    assert.equal(context.session.on, false);
    assert.ok(idleLimits.every(limit => limit === Infinity));
  }
});

async function listenerContext(options = {}) {
  let wallTime = 0;
  const mic = {
    rate: 16000, noise: 0.001, handler: null,
    open: async () => {}, add(fn) { this.handler = fn; },
    remove(fn) { if (this.handler === fn) this.handler = null; },
  };
  const context = vm.createContext({
    mic, speaking: { count: 0, quietUntil: 0 },
    performance: { now: () => wallTime },
    toPcm16: chunks => new Int16Array(chunks.reduce((n, c) => n + c.length, 0)),
    AbortSignal, fetch: async () => ({ ok: false, status: 404 }),
  });
  vm.runInContext(section('class Listener {', '/**\n * The phrase as 16 kHz') + '\nthis.Listener = Listener;', context);
  const listener = new context.Listener(options);
  await new Promise(resolve => setImmediate(resolve));
  return {
    listener, context, mic,
    feed(rms, count = 1, wallDelay = 100) {
      for (let i = 0; i < count; i++) {
        wallTime += wallDelay;
        mic.handler?.(new Float32Array(1600).fill(rms), rms);
      }
    },
  };
}

test('a natural pause stays in the same recorded turn', async () => {
  const { listener, feed } = await listenerContext();
  feed(0.03, 6); feed(0.0001, 14);
  assert.equal(listener.done, false);
  feed(0.03, 6); feed(0.0001, 19);
  const pcm = await listener.result;
  assert.equal(pcm.truncated, false);
  assert.equal(pcm.length, 45 * 1600);
});

test('quiet words after a loud onset are still captured', async () => {
  const { listener, feed } = await listenerContext();
  feed(0.4, 4); feed(0.008, 25);
  assert.equal(listener.done, false);
  feed(0.0001, 19);
  assert.equal((await listener.result).length, 48 * 1600);
});

test('steady room noise cannot keep a completed short request recording for 35 seconds', async () => {
  const { listener, feed, context } = await listenerContext();
  context.fetch = async () => ({ ok: true, json: async () => ({ speech_samples: 12800, last_speech_end: 12800 }) });
  feed(0.03, 8); feed(0.004, 18);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listener.done, false);
  feed(0.004, 12);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listener.done, true);
  const pcm = await listener.result;
  assert.equal(pcm.truncated, false);
  assert.ok(pcm.length < 16000 * 5);
});

test('noise without any detected speech resets capture instead of producing a request', async () => {
  const { listener, feed, context } = await listenerContext();
  context.fetch = async () => ({ ok: true, json: async () => ({ speech_samples: 0, last_speech_end: 0 }) });
  feed(0.006, 27);
  await new Promise(resolve => setImmediate(resolve));
  feed(0.006, 12);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listener.done, false);
  assert.equal(listener.heardSpeech, false);
  assert.ok(listener.chunks.length < 10);
});

test('a delayed speech check cannot finish a capture reset by Axis playback', async () => {
  const { listener, feed, context } = await listenerContext();
  let finishCheck;
  context.fetch = () => new Promise(resolve => { finishCheck = resolve; });
  feed(0.03, 8); feed(0.004, 22);
  assert.ok(finishCheck);
  context.speaking.count = 1;
  feed(0.2);
  finishCheck({ ok: true, json: async () => ({ speech_samples: 8000, last_speech_end: 8000 }) });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listener.done, false);
  assert.equal(listener.chunks.length, 0);
});

test('ongoing speech and invalid detector results never authorize an early stop', async () => {
  const { listener, feed, context } = await listenerContext();
  context.fetch = async (url, options) => ({ ok: true, json: async () => ({
    speech_samples: options.body.byteLength / 2, last_speech_end: options.body.byteLength / 2,
  }) });
  feed(0.03, 30);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listener.done, false);
  context.fetch = async () => ({ ok: true, json: async () => ({ speech_samples: 999999, last_speech_end: -1 }) });
  feed(0.03, 15);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(listener.done, false);
});

test('delayed background callbacks do not cut off speech or manufacture idle time', async () => {
  const { listener, feed } = await listenerContext({ maxIdleMs: 8000 });
  feed(0.0001, 1, 15000);
  assert.equal(listener.done, false);
  feed(0.03, 5); feed(0.0001, 1, 6000);
  assert.equal(listener.done, false);
  feed(0.03, 4); feed(0.0001, 19);
  assert.equal((await listener.result).truncated, false);
});

test('a time-limited recording is marked incomplete and never submitted for recognition', async () => {
  const { listener, feed, context } = await listenerContext({ maxSpeechMs: 500 });
  feed(0.03, 7);
  const pcm = await listener.result;
  assert.equal(pcm.truncated, true);
  context.fetch = () => { throw new Error('Incomplete recording was submitted'); };
  vm.runInContext(section('async function transcribe(pcm', '/* ---------- Drawing helpers') + '\nthis.decode = transcribe;', context);
  const result = await context.decode(pcm, 'request', 'accurate');
  assert.equal(result.text, '');
  assert.equal(result.reason, 'too_long');
});

test('joining a greeting cannot lose an incomplete recording marker', () => {
  const context = vm.createContext({});
  vm.runInContext(section('function joinPcm(', 'function setWakeLevel(') + '\nthis.join = joinPcm;', context);
  const greeting = new Int16Array(16000), request = new Int16Array(32000);
  request.truncated = true;
  assert.equal(context.join(greeting, request).truncated, true);
  assert.equal(context.join(greeting, new Int16Array(32000)).truncated, false);
  assert.equal(context.join(greeting, new Int16Array(40 * 16000)).truncated, true);
});

test('Axis speech and its echo are excluded from the next recording', async () => {
  const { listener, feed, context } = await listenerContext();
  feed(0.03, 4);
  context.speaking.count = 1;
  feed(0.2, 8);
  context.speaking.count = 0;
  feed(0.03, 5); feed(0.0001, 19);
  assert.equal((await listener.result).length, 24 * 1600);
});

test('an uncertain accurate reread cannot fall back to an actionable fast draft', async () => {
  const context = vm.createContext({ transcribe: async () => ({ text: '' }), matchWake: () => null });
  vm.runInContext(section('async function reread(', '/**\n * Listens for one request.') + '\nthis.reread = reread;', context);
  assert.equal(await context.reread(new Int16Array(16000), 'delete my files'), '');
  context.transcribe = async () => { throw new Error('decoder unavailable'); };
  assert.equal(await context.reread(new Int16Array(16000), 'delete my files'), '');
});

test('a repeat request keeps a wake session listening until a complete turn is heard', async () => {
  const requests = [{ text: '', owner: 'matched' }, { text: 'What time is it?', owner: 'matched' }];
  const spoken = [];
  let recordings = 0;
  const context = vm.createContext({
    session: { listener: null }, state: { hearing: 'accurate' }, orb: { setLevel() {} },
    Listener: class { constructor() { recordings++; this.result = Promise.resolve(new Int16Array(16000)); } },
    setOrb() {}, reportSpeech() {}, noteVoice() {}, matchWake: () => null,
    transcribe: async () => requests.shift(), sayLine: async text => spoken.push(text),
  });
  vm.runInContext(section('async function listenForRequest(', 'async function handleRequest(') + '\nthis.listen = listenForRequest;', context);
  assert.equal(await context.listen(() => true, 8000), 'What time is it?');
  assert.equal(recordings, 2);
  assert.equal(spoken.length, 1);
});

test('natural mode accepts Open Chrome without a speaker-length prompt', async () => {
  const context = vm.createContext({
    session: { listener: null }, state: { hearing: 'accurate' }, orb: { setLevel() {} },
    Listener: class { constructor() { this.result = Promise.resolve(new Int16Array(16000)); } },
    setOrb() {}, reportSpeech() {}, noteVoice() {}, matchWake: () => null,
    transcribe: async () => ({ text: 'Open Chrome', owner: 'not_required' }),
    sayLine: async () => assert.fail('A short command must not ask for a longer sentence'),
  });
  vm.runInContext(section('async function listenForRequest(', 'async function handleRequest(') + '\nthis.listen = listenForRequest;', context);
  assert.equal(await context.listen(() => true, Infinity), 'Open Chrome');
});

test('a recording too short to verify explains the voice check and keeps listening', async () => {
  const requests = [{ text: '', owner: 'too_short' }, { text: 'What time is it?', owner: 'matched' }];
  const spoken = [];
  const context = vm.createContext({
    session: { listener: null }, state: { hearing: 'accurate' }, orb: { setLevel() {} },
    Listener: class { constructor() { this.result = Promise.resolve(new Int16Array(16000)); } },
    setOrb() {}, reportSpeech() {}, noteVoice() {}, matchWake: () => null,
    ownerMessage: () => 'That recording was too short to verify your voice. Please try a slightly longer phrase.',
    transcribe: async () => requests.shift(), sayLine: async text => spoken.push(text),
  });
  vm.runInContext(section('async function listenForRequest(', 'async function handleRequest(') + '\nthis.listen = listenForRequest;', context);
  assert.equal(await context.listen(() => true, Infinity), 'What time is it?');
  assert.deepEqual(spoken, ['That recording was too short to verify your voice. Please try a slightly longer phrase.']);
});
