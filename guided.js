// Guided lessons: a voice walks through runnable code, and the lines it is talking about light up.
// Loaded before index.html's own script, which supplies h, $, load, save, loadSet, saveSet, meter, rich,
// codeBlock, callPython, toast, renderSide, CodeMirror, streamLLM, PROBLEMS and DESIGNS by the time
// anything here runs.
//
// The voice is pre-rendered audio (tools/narrate.py writes audio/guided and guided-audio.js), so listening
// costs nothing and works offline and on a phone. A chapter whose text changed since the last render falls
// back to the browser's own speech synthesis. Questions go to the model chosen in the menu (llm.js).

const guidedKey = (g, i) => g.id + ':' + i;
const guidedHeard = g => { const d = loadSet('guided'); return g.chapters.filter((_, i) => d.has(guidedKey(g, i))).length; };
const guidedLessonDone = g => guidedHeard(g) === g.chapters.length;
// A design or problem page links to its guided lesson, if there is one.
function guidedLink(ref) {
  const g = GUIDED.find(g => g.for === ref);
  return g && h('a', { className: 'badge g-badge', href: '#g/' + g.id }, '▶ Guided walkthrough, out loud');
}
// Narration text as nodes: {shown|spoken} shows the first half, `code` becomes <code>.
const guidedShown = item => guidedText(item).replace(/\{([^|}]*)\|[^}]*\}/g, '$1').split('`').map((t, i) => i % 2 ? h('code', {}, t) : t);
// "SQL joins: the four traps" is set with its second half in the accent.
const guidedTitle = g => { const [a, ...b] = g.title.split(': '); return b.length ? [a + ': ', h('i', {}, b.join(': '))] : [g.title]; };
const guidedIcon = (d, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const guidedLine = (d, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const GUIDED_PLAY = 'M8 5v14l12-7z', GUIDED_PAUSE = 'M7 5h4v14H7zM13 5h4v14h-4z';

// What a voice can read from an answer: no code blocks, no symbols.
const GUIDED_SAY = { gt: 'G T', lt: 'L T', ge: 'G E', le: 'L E', eq: 'E Q', ne: 'N E', repr: 'repper' };
const guidedSpeakable = t => t.replace(/```[\s\S]*?(```|$)/g, ' ')
  .replace(/__([a-z]+(?:_[a-z]+)*)__/g, (_, n) => 'dunder ' + (GUIDED_SAY[n] || n.replace(/_/g, ' ')))
  .replace(/[`*#"]/g, '')
  .replace(/>=/g, ' greater than or equal to ').replace(/<=/g, ' less than or equal to ').replace(/==/g, ' double equals ')
  .replace(/</g, ' less than ').replace(/>/g, ' greater than ').replace(/&/g, ' ampersand ').replace(/\|/g, ' pipe ')
  .replace(/([A-Za-z_])\.([A-Za-z_])/g, '$1 dot $2').replace(/([A-Za-z0-9])_([A-Za-z0-9])/g, '$1 $2')
  .replace(/[()[\]{}\\]/g, ' ').replace(/\s+/g, ' ').trim();

addEventListener('keydown', e => window.guidedKeys?.(e));

// One lesson as a card: used on the home page and on the list of lessons.
function guidedCard(g) {
  const n = guidedHeard(g), all = g.chapters.length;
  return h('a', { className: 'lesson', href: '#g/' + g.id },
    h('small', {}, `${g.group} · about ${g.minutes} min`), h('b', {}, g.title), h('span', {}, g.tag),
    h('div', { className: 'foot' }, meter(n, all), `${n}/${all}`, h('em', {}, n === all ? 'Again' : n ? 'Continue' : 'Listen')));
}

function renderGuidedIndex() {
  $('page').replaceChildren(
    h('div', { className: 'crumb' }, `${GUIDED.length} lessons · about ${GUIDED.reduce((s, g) => s + g.minutes, 0)} minutes`),
    h('h1', {}, 'Lessons, ', h('i', {}, 'out loud')),
    h('p', { className: 'lede' }, 'A voice explains while the code it is talking about lights up. Every example is live: change it and run it. Interrupt whenever you like and ask a question, out loud or typed.'),
    h('div', { className: 'lessons', style: 'margin-top:28px' }, ...GUIDED.map(guidedCard)),
  );
}

function renderGuided(g) {
  const done = loadSet('guided');
  const recorded = (typeof GUIDED_AUDIO !== 'undefined' && GUIDED_AUDIO[g.id]) || {};
  const synth = window.speechSynthesis;
  const st = { ch: Math.min(+(load('gat:' + g.id) || 0), g.chapters.length - 1), s: 0, playing: false, paused: false, token: 0, speed: +(load('gspeed') || 1) };
  // Your edits to a chapter's example are kept in this browser, as long as the lesson's own code has not changed since.
  const editKey = i => 'gcode:' + g.id + ':' + i;
  const edited = i => { try { const e = JSON.parse(load(editKey(i))); return e?.from === g.chapters[i].code ? e.code : undefined; } catch { return undefined; } };
  let cm = null, lit = [], sayEls = [], cardEls = [], out = null, outBox = null, status = null, runSeq = 0, raf = 0, rec = null, askSeq = 0;
  let mute = false;            // the browser turned out to have no voice of its own
  let interrupted = false;     // a question stopped the lesson mid-chapter, so offer the way back
  const msgs = [];             // the conversation with the model for this lesson
  const phone = () => matchMedia('(max-width: 900px)').matches;

  const audio = new Audio();
  // A chapter's recording is fetched whole and played from a blob: seeking to a sentence then works on any
  // static server, including python -m http.server, which does not answer range requests.
  // A failed download is retried a few times and never cached, so one dropped request (common when the browser
  // reaches the server across WSL) does not leave a chapter without its recording for the rest of the visit.
  const blobs = {};
  const download = async src => {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(src);
        if (!r.ok) throw Object.assign(new Error(r.status), { status: r.status });
        return URL.createObjectURL(await r.blob());
      } catch (e) {
        if (e.status === 404 || attempt >= 3) throw e;
        await new Promise(ok => setTimeout(ok, [300, 1000, 2500][attempt]));
      }
    }
  };
  const fetched = src => blobs[src] ??= download(src).catch(e => { delete blobs[src]; throw e; });
  // Recorded audio is used only when it was rendered from exactly the text on screen.
  // Voice is one switch for everything that makes or takes sound: narration, answers read aloud, the mic.
  // Off, a lesson is read along: Space and the arrows step through the sentences.
  const voiceOn = () => load('voice') !== '0';
  const voice = (i = st.ch) => voiceOn() && recorded[i] && recorded[i].hash === guidedHash(g.chapters[i]) ? recorded[i] : null;

  // ── Skeleton: the chapters go in the top bar, the player in the footer, the two panes in between
  const root = h('div', { className: 'g-main' });
  const tabs = $('nav'), bar = $('player');
  const script = h('div', { className: 'g-script' }), talk = h('div', { className: 'g-talk' }), work = h('div', { className: 'g-work' });
  const playBtn = h('button', { className: 'ic g-play', title: 'Play / pause (Space)', 'aria-label': 'Play', onclick: () => toggle() });
  const prevBtn = h('button', { className: 'ic', 'aria-label': 'Previous sentence', title: 'Previous sentence (←)', innerHTML: guidedIcon('M6 5h2v14H6zM20 5v14L9 12z'), onclick: () => play(st.s - 1) });
  const nextBtn = h('button', { className: 'ic', 'aria-label': 'Next sentence', title: 'Next sentence (→)', innerHTML: guidedIcon('M16 5h2v14h-2zM4 5v14l11-7z'), onclick: () => play(st.s + 1) });
  const where = h('strong'), track = h('i'), voiceNote = h('div', { className: 'g-voice' });
  const viz = h('div', { className: 'g-viz', 'aria-hidden': 'true' }, ...[.5, .9, .35, 1, .6, .8, .3, .7, .95, .45, .75, .4].map((v, i) => h('i', { style: `--h:${v};--i:${i}` })));
  const speed = h('select', { className: 'g-speed', 'aria-label': 'Speed' }, ...[0.9, 1, 1.15, 1.3, 1.5].map(v => h('option', { value: String(v) }, v + '×')));
  speed.value = String(st.speed);
  if (!speed.value) { speed.value = '1'; st.speed = 1; }
  speed.onchange = () => { st.speed = +speed.value; save('gspeed', speed.value); audio.playbackRate = st.speed; if (st.playing && !voice()) play(st.s); };
  const auto = h('input', { type: 'checkbox', checked: load('gauto') === '1', onchange: () => save('gauto', auto.checked ? '1' : '0') });
  const aloud = h('input', { type: 'checkbox', checked: load('gspeak') !== '0' });
  aloud.onchange = () => { save('gspeak', aloud.checked ? '1' : '0'); if (!aloud.checked) synth?.cancel(); };
  const voiceBox = h('input', { type: 'checkbox', checked: voiceOn() });
  const aloudOpt = h('label', { className: 'g-opt wide', title: 'Read the model\'s answers to your questions with the browser\'s voice' }, aloud, ' Read answers aloud');
  voiceBox.onchange = () => { save('voice', voiceBox.checked ? '1' : '0'); halt(); voiced(); };
  bar.replaceChildren(
    h('div', { className: 'g-ctl' }, prevBtn, playBtn, nextBtn),
    h('div', { className: 'g-where' }, where, h('div', { className: 'g-track' }, track)),
    viz,
    h('label', { className: 'g-opt' }, h('span', { className: 'wide' }, 'Speed'), speed),
    h('label', { className: 'g-opt wide', title: 'Keep talking into the next chapter instead of stopping so you can try the code' }, auto, " Don't stop between chapters"),
    h('label', { className: 'g-opt', title: 'Narration, answers read aloud and the mic. Off: read along with Space and the arrows.' }, voiceBox, ' Voice'),
    aloudOpt,
    voiceNote);
  bar.hidden = false;

  // ── Asking
  const thread = h('div', { className: 'g-thread', hidden: true },
    h('div', { className: 'g-thread-h' }, h('span', {}, 'Your questions'),
      h('button', { className: 'ghost-link', style: 'font:12px var(--sans);text-transform:none;letter-spacing:0', onclick: () => { halt(); msgs.length = 0; interrupted = false; thread.querySelectorAll('.g-uq, .g-ua, .g-back').forEach(el => el.remove()); thread.hidden = true; } }, 'Clear')));
  const q = h('input', { className: 'g-q', placeholder: 'Ask about this chapter…', autocomplete: 'off', enterKeyHint: 'send', maxLength: 600, 'aria-label': 'Type a question' });
  const mic = h('button', { className: 'g-mic', type: 'button', title: 'Ask out loud (T)', 'aria-label': 'Ask out loud', onclick: () => listen(),
    innerHTML: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>' });
  const hint = h('div', { className: 'g-hint', 'aria-live': 'polite' });
  const idleHint = () => {
    hint.classList.remove('hot');
    hint.replaceChildren(...(llmReady() ? [voiceOn() ? `Press T and ask out loud, or type. Answered by ${llmModel()}.` : `Type a question. Answered by ${llmModel()}.`]
      : ['To ask questions, ', h('button', { className: 'ghost-link', type: 'button', onclick: () => window.openModel() }, 'pick a model'), '. Listening needs no key.']));
  };
  const askForm = h('form', { className: 'g-askbar', onsubmit: e => { e.preventDefault(); const v = q.value; q.value = ''; ask(v); } },
    mic, q, h('button', { className: 'g-send', title: 'Ask', 'aria-label': 'Ask', innerHTML: guidedLine('M12 19V5M6 11l6-6 6 6', 18) }));
  talk.append(script, h('div', { className: 'g-ask' }, thread, askForm, hint));
  function voiced() {
    mic.hidden = aloudOpt.hidden = !voiceOn();
    startBtn.lastChild.textContent = startLabel();
    idleHint();
    mark();
  }

  function system() {
    const c = g.chapters[st.ch], [kind, id] = (g.for || '').split('/');
    const d = kind === 'd' && DESIGNS.find(x => x.id === id), p = kind === 'p' && PROBLEMS.find(x => x.id === id);
    const background = d ? `THE WRITTEN VERSION OF THIS TOPIC\n${d.reqs}\n\n${d.worked || d.steps.join('\n')}\n\nWhat interviewers push on:\n${d.deep.map(([a, b]) => `Q: ${a}\nA: ${b}`).join('\n')}`
      : p ? `THE PRACTICE PROBLEM THIS LESSON BELONGS TO\n${p.prompt}\n\nInsight:\n${p.insight}\n\nReference solution:\n${p.solution}` : '';
    return `You are the voice of a guided interview-prep lesson called "${g.title}". The listener paused it to ask you something. They are a senior engineer preparing for interviews, and your reply is read aloud, so write for the ear.

- Answer directly in two to four short sentences of plain English. No markdown, lists or headings.
- Refer to code by name ("the by_id dictionary", "the ON clause") instead of spelling it out. Only if they ask to see code, add one short fenced block after the spoken answer; it is shown but not read.
- Where it helps, phrase it the way they could say it to an interviewer.
- Stay consistent with the lesson material below. If the question is outside it, answer briefly from what you know.

THE LISTENER IS ON CHAPTER ${st.ch + 1} OF ${g.chapters.length}: ${c.title}
All chapters: ${g.chapters.map((x, i) => `${i + 1}. ${x.title}`).join('; ')}

WHAT THE NARRATOR SAYS IN THIS CHAPTER
${c.say.map(s => guidedSpoken(guidedText(s))).join(' ')}
${c.notes ? '\nTEACHER\'S NOTES\n' + c.notes.map(n => '- ' + n).join('\n') + '\n' : ''}${cm ? `
CODE ON SCREEN, which the listener may have edited
${cm.getValue()}

WHAT IT PRINTED WHEN LAST RUN
${out?.textContent.slice(0, 3000) || '(nothing yet)'}
${g.prelude ? '\nSETUP THAT RUNS BEFORE IT\n' + g.prelude : ''}` : ''}
${background}`;
  }

  async function ask(text) {
    text = text.trim();
    if (!text) return;
    interrupted ||= st.playing;
    halt();
    const my = ++askSeq;
    const ael = h('div', { className: 'g-ua' }, h('span', { className: 'faded' }, 'Thinking…'));
    thread.querySelector('.g-back')?.remove();
    thread.append(h('p', { className: 'g-uq' }, text), ael);
    thread.hidden = false;
    thread.scrollTop = thread.scrollHeight;
    if (phone()) ael.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    msgs.push({ role: 'user', content: text });
    let said = 0;
    // Speak each sentence as soon as it is complete; the browser queues them in order.
    const speak = (full, final) => {
      if (!aloud.checked || !voiceOn() || !synth || my !== askSeq) return;
      const rest = full.slice(said), cut = final ? rest.length : Math.max(rest.lastIndexOf('. '), rest.lastIndexOf('? '), rest.lastIndexOf('! '), rest.lastIndexOf('\n')) + 1;
      if (cut <= 0 || (rest.slice(0, cut).split('```').length % 2 === 0 && !final)) return;   // never cut inside a code block
      const words = guidedSpeakable(rest.slice(0, cut));
      said += cut;
      if (!words) return;
      const u = new SpeechSynthesisUtterance(words);
      u.lang = 'en-US';
      synth.speak(u);
    };
    try {
      const full = await streamLLM(system(), msgs.slice(-8), t => { if (my === askSeq) { ael.replaceChildren(rich(t)); thread.scrollTop = thread.scrollHeight; speak(t, false); } });
      msgs.push({ role: 'assistant', content: full });
      speak(full, true);
    } catch (e) {
      msgs.pop();
      if (my === askSeq) ael.replaceChildren(h('span', { className: 'g-err' }, ...(e.message.startsWith('no API key')
        ? ['No model set up yet. ', h('button', { className: 'ghost-link', type: 'button', onclick: () => window.openModel() }, 'Pick a model'), ', then ask again.'] : [`Couldn't get an answer: ${e.message.slice(0, 200)}`])));
    }
    if (my === askSeq && interrupted) thread.append(h('button', { className: 'g-back', onclick: () => play(st.s) }, '▸ Back to the lesson'));
    thread.scrollTop = thread.scrollHeight;
    idleHint();
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listen() {
    if (rec) return rec.stop();
    if (!voiceOn()) return q.focus();
    if (!SR) { hint.textContent = 'No speech recognition in this browser (Chrome and Safari have it). Type the question.'; return q.focus(); }
    interrupted ||= st.playing;
    halt();
    q.value = '';
    rec = new SR();
    rec.lang = localStorage.getItem('lang') || 'en-US';
    rec.interimResults = true;
    rec.onresult = e => q.value = [...e.results].map(r => r[0].transcript).join('');
    rec.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') hint.textContent = 'Mic error: ' + e.error; };
    rec.onend = () => {
      const heard = q.value.trim(), cancelled = rec?.cancelled;
      rec = null;
      mic.classList.remove('on'); mic.setAttribute('aria-label', 'Ask out loud');
      idleHint();
      if (heard && !cancelled && root.isConnected) { q.value = ''; ask(heard); }
    };
    try { rec.start(); } catch { rec = null; return; }
    mic.classList.add('on'); mic.setAttribute('aria-label', 'Stop and send');
    hint.classList.add('hot');
    hint.textContent = 'Listening. Stop talking and it sends itself. Esc cancels.';
  }

  // ── Voice
  function halt() {                         // stop every sound; the lesson stays where it is
    st.token++;
    st.playing = st.paused = false;
    cancelAnimationFrame(raf);
    audio.pause();
    synth?.cancel();
    askSeq++;
    mark();
  }
  // Resolves false when the browser has no voice to say it with (being cut off by the listener is not a failure).
  const utter = text => new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = st.speed;
    u.onend = () => resolve(true);
    u.onerror = e => resolve(e.error === 'interrupted' || e.error === 'canceled');
    synth.speak(u);
  });
  function play(s = st.s) {
    const c = g.chapters[st.ch], a = voice();
    halt();
    const my = st.token;
    interrupted = false;
    thread.querySelector('.g-back')?.remove();
    uncover();
    st.s = Math.max(0, Math.min(s, c.say.length - 1));
    st.playing = true;
    mark(true);
    if (a) {
      const go = () => {
        if (my !== st.token) return;
        audio.currentTime = a.starts[st.s];
        audio.playbackRate = st.speed;
        audio.play().catch(() => { if (my === st.token) { st.playing = false; mark(); } });
        const tick = () => {
          if (my !== st.token) return;
          let i = a.starts.length - 1;
          while (i > 0 && audio.currentTime < a.starts[i] - 0.06) i--;
          if (i !== st.s) { st.s = i; mark(true); }
          track.style.width = Math.min(100, 100 * audio.currentTime / a.end) + '%';
          raf = requestAnimationFrame(tick);
        };
        tick();
      };
      // Only a recording that is really not there (404) falls back to the browser's voice. Anything else stops
      // and says so: pressing play again downloads it again.
      const missing = e => {
        if (my !== st.token) return;
        if (e?.status === 404) { delete recorded[st.ch]; return play(st.s); }
        delete blobs[a.src]; delete audio.dataset.src;
        st.playing = false; mark();
        toast(h('span', {}, h('strong', {}, "Couldn't load this chapter's recording. "), 'Press play to try again.'));
      };
      fetched(a.src).then(url => {
        if (my !== st.token) return;
        if (audio.dataset.src !== a.src) { audio.dataset.src = a.src; audio.src = url; }
        audio.onended = () => my === st.token && chapterEnd();
        audio.onerror = () => missing();
        audio.readyState >= 1 ? go() : audio.addEventListener('loadedmetadata', go, { once: true });
      }, missing);
    } else if (synth && !mute && voiceOn()) {
      (async () => {
        for (; my === st.token; st.s++, mark(true)) {
          for (const part of guidedParts(c.say[st.s])) {
            const spoke = await utter(part);
            if (my !== st.token) return;
            if (!spoke) { mute = true; st.playing = false; return mark(); }   // do not race through a chapter nobody heard
          }
          if (st.s === c.say.length - 1) return chapterEnd();
        }
      })();
    } else {                                // read along: stepping onto the last sentence finishes the chapter
      st.playing = false;
      mark();
      if (st.s === c.say.length - 1) chapterEnd();
    }
  }
  function toggle() {
    const c = g.chapters[st.ch];
    if (!st.playing) return play(st.s >= c.say.length - 1 && done.has(guidedKey(g, st.ch)) ? 0 : st.s);
    st.paused = !st.paused;
    if (voice()) st.paused ? audio.pause() : audio.play();
    else st.paused ? synth.pause() : synth.resume();
    mark();
  }
  function chapterEnd() {
    st.token++;
    st.playing = st.paused = false;
    cancelAnimationFrame(raf);
    const first = !done.has(guidedKey(g, st.ch));
    done.add(guidedKey(g, st.ch));
    saveSet('guided', done);
    if (first) renderSide();
    if (auto.checked && st.ch < g.chapters.length - 1) return open(st.ch + 1, true);
    drawTabs();
    mark();
    track.style.width = '100%';
    const next = script.querySelector('.g-next');
    next?.classList.add('ready');
    next?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (first && guidedLessonDone(g)) toast(h('span', {}, h('strong', {}, 'Lesson finished. '), 'Now say it yourself, without the voice.'));
  }

  // Keep the sentence being spoken where it can be read. On a wide screen the transcript scrolls in its own pane.
  // On a phone the page scrolls, and the readable band is below the pinned code and above the player; it only
  // moves when the sentence has left that band, so the page is not in constant motion.
  function reveal(el) {
    if (!phone()) return el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const r = el.getBoundingClientRect(), top = work.getBoundingClientRect().bottom + 10, bottom = innerHeight - bar.offsetHeight - 24;
    if (r.top < top || r.bottom > bottom) scrollBy({ top: r.top - top, behavior: 'smooth' });
  }

  // Mark the current sentence and light up what it refers to.
  function mark(scroll) {
    const c = g.chapters[st.ch], shown = st.playing || st.s > 0;
    sayEls.forEach((el, i) => { el.classList.toggle('past', i < st.s); el.classList.toggle('now', i === st.s && shown); });
    if (scroll && sayEls[st.s]) reveal(sayEls[st.s]);
    light(scroll);
    where.textContent = `${st.ch + 1}. ${c.title}`;
    if (!voice() || !st.playing) track.style.width = 100 * (st.s + (st.playing ? 1 : 0)) / c.say.length + '%';
    const going = st.playing && !st.paused;
    playBtn.innerHTML = guidedIcon(going ? GUIDED_PAUSE : GUIDED_PLAY, 20);
    playBtn.setAttribute('aria-label', going ? 'Pause' : 'Play');
    viz.classList.toggle('speaking', going);
    const off = !voiceOn();
    const state = off ? 'voice off: read along' : voice() ? 'recorded' : synth && !mute ? 'not recorded yet: browser voice' : 'no voice here: read along';
    voiceNote.replaceChildren(voice() ? 'Kokoro · Heart' : 'This chapter', h('br'), h('b', {}, state));
    voiceNote.classList.toggle('warn', !voice() && !off);
    voiceNote.dataset.voice = off ? 'off' : voice() ? 'recorded' : synth && !mute ? 'browser' : 'none';
  }
  function light(scroll) {
    const hl = g.chapters[st.ch].say[st.s]?.hl, show = hl && (st.playing || st.s > 0);
    cardEls.forEach(el => el.classList.toggle('on', !!show && el.dataset.k === hl));
    if (show && scroll) cardEls.find(el => el.dataset.k === hl)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (!cm) return;
    lit.forEach(n => cm.removeLineClass(n, 'background', 'g-said'));
    lit = [];
    if (!show) return;
    const lines = cm.getValue().split('\n'), [from, to] = Array.isArray(hl) ? hl : [hl, hl];
    const a = lines.findIndex(l => l.includes(from));
    if (a < 0) return;                      // the listener edited that line away
    let b = lines.findIndex((l, i) => i >= a && l.includes(to));
    if (b < 0) b = a;
    for (let n = a; n <= b; n++) lit.push(cm.addLineClass(n, 'background', 'g-said'));
    if (scroll) {
      const box = cm.getWrapperElement().parentNode, top = cm.heightAtLine(a, 'local'), bottom = cm.heightAtLine(b + 1, 'local');
      if (top < box.scrollTop + 8 || bottom > box.scrollTop + box.clientHeight - 8) box.scrollTo({ top: Math.max(0, top - 48), behavior: 'smooth' });
    }
  }

  // ── Running the example: the lesson's prelude first, then what is in the editor.
  async function run() {
    if (!cm) return;
    const my = ++runSeq, pre = out, box = outBox, label = status;
    label.textContent = 'running… (the first run starts Python)';
    const t0 = performance.now();
    const r = await callPython({ code: g.prelude || '', tests: [], setup: cm.getValue() });
    if (my !== runSeq) return;
    // The harness reports its own frames too; show the error from the listener's code down.
    const err = r.error && r.error.slice(Math.max(0, r.error.indexOf('File "<string>"'))).replaceAll('"<string>"', 'example.py');
    pre.replaceChildren(r.out || '', err ? h('span', { className: 'g-err' }, err) : '');
    label.textContent = r.error ? 'error' : 'ok';
    label.title = `${Math.round(performance.now() - t0)} ms`;
    label.classList.toggle('g-err', !!r.error);
    box.classList.remove('fresh'); void box.offsetWidth; box.classList.add('fresh');
  }

  // ── A chapter
  function drawTabs() {
    tabs.replaceChildren(
      h('a', { className: 'pill back', href: '#g', title: 'All lessons' }, '‹ Lessons'),
      ...g.chapters.map((c, i) => h('button', {
        className: 'pill g-tab' + (i === st.ch ? ' on' : '') + (done.has(guidedKey(g, i)) ? ' done' : ''), role: 'tab', 'aria-selected': String(i === st.ch),
        onclick: () => open(i, true),
      }, h('span', { className: 'num' }, done.has(guidedKey(g, i)) && i !== st.ch ? '✓' : String(i + 1)), c.tab)));
    tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function open(i, autoplay) {
    halt();
    st.ch = i; st.s = 0;
    save('gat:' + g.id, String(i));
    const c = g.chapters[i], next = g.chapters[i + 1];
    drawTabs();
    sayEls = c.say.map((s, k) => h('p', { className: 'g-s', onclick: () => play(k) }, ...guidedShown(s)));
    const title = id => (id[0] === 'p' ? PROBLEMS : DESIGNS).find(x => x.id === id.slice(2))?.title.replace(/^[A-Z]?\d+\.\s*/, '');
    script.replaceChildren(
      h('div', { className: 'kicker' }, `${g.title} · chapter ${i + 1} of ${g.chapters.length}`),
      h('h1', {}, c.title),
      ...sayEls,
      next ? h('button', { className: 'next-bar g-next', onclick: () => open(i + 1, true) },
          h('div', {}, h('div', { className: 'label' }, c.code ? 'Try the code, then continue' : 'Next'), h('strong', {}, `${i + 2}. ${next.title}`)),
          h('span', { innerHTML: guidedLine('M5 12h14M13 6l6 6-6 6') }))
        : h('div', { className: 'next-bar g-next g-practice' },
          h('div', {}, h('div', { className: 'label' }, 'That was the last chapter. Now do it without the voice:'),
            ...(g.practice || []).filter(title).map(id => h('a', { className: 'nav-link', href: '#' + id }, title(id))),
            g.for && h('a', { className: 'nav-link', href: '#' + g.for }, 'The written version: ' + title(g.for)))),
    );
    script.scrollTop = 0;
    cm = null; lit = []; cardEls = [];
    if (c.code) {
      const host = h('div', { className: 'g-cm' });
      const runBtn = h('button', { className: 'btn primary g-run', onclick: () => run() }, h('span', { innerHTML: guidedIcon('M7 4v16l13-8z', 12) }), 'Run', h('kbd', {}, navigator.platform.includes('Mac') ? '⌘↵' : 'Ctrl ↵'));
      cm = CodeMirror(host, {
        value: edited(i) ?? c.code, mode: 'python', theme: 'ih', lineNumbers: true, indentUnit: 4, viewportMargin: Infinity,
        lineWrapping: true,     // half of a line is worse than a wrapped one
        keyMap: load('vim') === '0' ? 'default' : 'vim',
        extraKeys: {
          Tab: e => e.somethingSelected() ? e.indentSelection('add') : e.execCommand('insertSoftTab'),
          'Shift-Tab': e => e.indentSelection('subtract'), 'Cmd-Enter': () => run(), 'Ctrl-Enter': () => run(),
        },
      });
      cm.on('change', () => { const v = cm.getValue(); v === c.code ? localStorage.removeItem('grind:' + editKey(i)) : save(editKey(i), JSON.stringify({ from: c.code, code: v })); light(); });
      out = h('pre', { className: 'g-outp' });
      status = h('span', { className: 'g-status' });
      outBox = h('div', { className: 'g-out' }, h('div', { className: 'g-out-h' }, 'Output', status, pyChip()), out);
      // The tables and helpers a lesson's code runs on are one click away, in place of the editor.
      const setup = g.prelude && h('div', { className: 'g-setup', hidden: true }, h('p', {}, 'This runs before every example in the lesson. Read-only.'), codeBlock(g.prelude));
      const setupBtn = g.prelude && h('button', { className: 'btn g-setup-btn', onclick: () => { setup.hidden = !setup.hidden; host.hidden = !setup.hidden; setupBtn.textContent = setup.hidden ? 'Tables and helpers' : 'Back to the example'; if (setup.hidden) cm.refresh(); } }, 'Tables and helpers');
      work.replaceChildren(...[
        h('div', { className: 'g-file' }, h('div', { className: 'name' }, 'example.py ', h('span', {}, '· edit me')), setupBtn,
          h('button', { className: 'btn g-reset', onclick: () => { cm.setValue(c.code); run(); } }, 'Reset'), runBtn),
        host, setup, outBox].filter(Boolean));
      cm.refresh();
      run();
    } else {
      cardEls = c.cards.map(card => h('div', { className: 'card', 'data-k': card.k }, h('h4', {}, card.title),
        card.text ? h('p', {}, card.text) : h('div', { className: 'rows' }, ...card.rows.map(r => h('div', {}, h('b', {}, r[0]), h('span', {}, r[1]), r[2] && h('em', {}, r[2]))))));
      work.replaceChildren(h('div', { className: 'g-cards' }, ...cardEls));
    }
    track.style.width = '0%';
    idleHint();
    for (const k of [i, i + 1]) if (voice(k)) fetched(voice(k).src).catch(() => {});   // have this chapter and the next ready
    mark();
    if (autoplay) play(0);
    else scrollTo(0, 0);
  }

  function uncover() { cover.classList.add('gone'); cover.inert = true; }

  // ── The start screen: one press starts the voice (browsers want a press before any sound anyway)
  const heard = guidedHeard(g), resume = st.ch > 0 && !guidedLessonDone(g);
  const [kind] = (g.for || '').split('/');
  const startLabel = () => voiceOn() ? (resume ? `Continue at chapter ${st.ch + 1}` : heard === g.chapters.length ? 'Listen again' : 'Start listening')
    : resume ? `Continue reading at chapter ${st.ch + 1}` : 'Start reading';
  const startBtn = h('button', { className: 'big', onclick: () => play(0) }, h('span', { innerHTML: guidedIcon('M7 4v16l13-8z') }), startLabel());
  const cover = h('div', { className: 'cover' }, h('div', {},
    h('div', { className: 'kicker' }, `A narrated, runnable lesson · ${g.chapters.length} chapters · about ${g.minutes} minutes`),
    h('h2', {}, ...guidedTitle(g)),
    h('p', {}, g.blurb || g.tag),
    h('div', { className: 'rowx' }, startBtn,
      h('button', { className: 'ghost-link', onclick: () => uncover() }, 'Read it without sound'),
      resume && h('button', { className: 'ghost-link', onclick: () => open(0, true) }, 'Start from chapter 1'),
      g.for && h('a', { className: 'ghost-link', href: '#' + g.for }, kind === 'd' ? 'The written version' : 'The practice problem')),
    h('div', { className: 'keys' },
      h('span', {}, h('kbd', {}, 'Space'), 'play / pause'), h('span', {}, h('kbd', {}, '←'), h('kbd', {}, '→'), 'sentence'),
      h('span', {}, h('kbd', {}, 'Ctrl'), h('kbd', {}, 'Enter'), 'run the code'), h('span', {}, h('kbd', {}, 'T'), 'interrupt and ask a question out loud'))));

  window.guidedModelChanged = () => root.isConnected && idleHint();
  window.guidedStop = () => { halt(); if (rec) { rec.cancelled = true; rec.abort(); } };
  window.guidedKeys = e => {
    if (!root.isConnected || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || document.body.classList.contains('drawer')) return;
    if (e.key === 'Escape' && rec) { rec.cancelled = true; return rec.abort(); }
    if (e.target.closest('input, textarea, select, .CodeMirror')) return;
    if (e.key === ' ') { e.preventDefault(); if (e.target.closest('button')) e.target.blur(); toggle(); }
    else if (e.key === 'ArrowRight') play(st.s + 1);
    else if (e.key === 'ArrowLeft') play(st.s - 1);
    else if ((e.key === 't' || e.key === 'T') && voiceOn()) { e.preventDefault(); uncover(); listen(); }
  };

  root.append(work, talk, cover);
  $('page').replaceChildren(root);
  open(st.ch, false);
  voiced();
  startBtn.focus({ preventScroll: true });
}
