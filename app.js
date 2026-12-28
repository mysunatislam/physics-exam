(() => {
// Wording. A page in another language sets window.T before this file loads.
const T = Object.assign({
  abc: 'abcd', num: String,
  closed: 'This exam is not open yet. Ask your teacher.',
  facts: i => `<span><b>${i.count}</b> questions</span><span><b>${i.minutes}</b> minutes</span><span><b>+1</b> for each correct answer</span>`,
  neg: n => n ? `Each wrong answer loses ${n} mark. A blank answer loses nothing.` : 'There is no penalty for a wrong answer.',
  tries: n => n > 1 ? `<b>${n} attempts for each student.</b> Submitting ends an attempt.` : '<b>One attempt for each student.</b> After you submit, you cannot start again.',
  retry: 'Could not reach the exam server. Trying again…', starting: 'Starting…', start: 'Start the exam', nonet: 'No connection. Check the internet and press Start again.',
  errs: { code: 'That access code is not right. Check it with your teacher.', locked: 'Too many wrong codes. Wait 10 minutes, then try again.', used: 'This name has already taken the exam. If it was not you, write your full name, or ask your teacher.', closed: 'This exam is not open.', active: 'This name is taking the exam on another device now. If that is you, close it there, wait 2 minutes and press Start again. If not, write your full name.' }, failed: 'Could not start. Try again.',
  count: (n, t) => `${n} of ${t} answered`, qlabel: (n, a) => `Question ${n}, ${a ? 'answered' : 'not answered'}`, where: (n, t) => `<b>Question ${n}</b> of ${t}`, final: a => `Answer (${a}) is final.`,
  sure: 'Submit now?', blank: n => n ? `${n} question${n > 1 ? 's are' : ' is'} still blank.` : 'You have answered every question.', noreturn: 'You cannot return to the exam after submitting.', stay: 'Keep working', submit: 'Submit the exam',
  back: 'Your exam is not finished', saved: (name, n) => `${name}, you have answered ${n}. The clock is still running.`, cont: 'Continue the exam', other: 'I am another student',
  mine: n => `An unfinished exam in this name has ${n} answered. Is it yours?`, yes: 'Yes, continue it', no: 'No, change the name',
  why: { time: 'The time is up.', student: 'Well done for finishing.' }, teacher: 'Your teacher will get the result.',
  sending: 'Sending your answers. Keep this page open…', got: 'Your answers have been received. You can close this page.', wait: 'No connection. Keep this page open until your answers are sent.'
}, window.T);
const KEY = (window.EXAM || 'physics') + '-exam-unsent';
let phase = 'gate', token, name = '', qs, chapters, ans = {}, sent = '', cur = 0, endAt, away = 0, wake, out = false, saving = false, dirty = false, ticker, beat;
const total = () => Object.keys(ans).length;
const keep = why => { try { localStorage.setItem(KEY, JSON.stringify({ token, name, ans, away, why })); } catch {} };
const clear = () => { try { localStorage.removeItem(KEY); } catch {} };

// ---------- entry ----------
async function gate() {
  let left; try { left = JSON.parse(localStorage.getItem(KEY)); } catch {}
  for (;;) try {
    if (left) {                                  // this device was used before: send what it still holds
      const done = left.why === 'student' || left.why === 'time', r = await api({ do: done ? 'submit' : 'save', bye: true, ...left });
      if (!done && r.ok && await ask(T.back, T.saved(r.name, T.num([...r.ans].filter(c => c !== '-').length)), T.cont, T.other)) {
        token = left.token; away = left.away || 0; const s = await api({ do: 'start', token }); if (s.ok) return begin(s); }
      clear(); left = null; token = undefined; away = 0;
    }
    const i = await api({ do: 'info' });
    if (!i.ok) throw 0;
    if (i.state !== 'open') { $('facts').textContent = T[i.state]; return; }
    $('facts').innerHTML = T.facts(i);
    $('negrule').textContent = T.neg(i.neg); $('tryrule').innerHTML = T.tries(i.tries);
    $('inapp').hidden = !/FBAN|FBAV|FB_IAB|Instagram|Line\//.test(navigator.userAgent);
    $('entry').hidden = false; return;
  } catch { $('facts').textContent = T.retry; await wait(4000); }
}
const ask = (h, p, a, b) => new Promise(ok => { dialog('<h1></h1><p></p><div class="row"><button class="main" id="yes"></button><button id="no"></button></div>');
  $('box').querySelector('h1').textContent = h; $('box').querySelector('p').textContent = p; $('yes').textContent = a; $('no').textContent = b;
  $('yes').onclick = () => { $('veil').hidden = true; ok(true); }; $('no').onclick = () => { $('veil').hidden = true; ok(false); }; $('yes').focus(); });
$('form').onsubmit = e => { e.preventDefault(); enter(false); };
async function enter(mine) {
  if (phase !== 'gate') return;
  phase = 'starting'; $('go').disabled = true; $('go').textContent = T.starting; $('msg').textContent = '';
  token = token || [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
  let r; for (let n = 0; n < 4 && !r; n++) try { r = await api({ do: 'start', token, mine, name: $('name').value.trim(), code: $('code').value, device: navigator.userAgent }); } catch { await wait(1500); }
  if (r && r.ok) return begin(r);
  phase = 'gate'; $('go').disabled = false; $('go').textContent = T.start;
  if (r && r.err === 'mine') { if (await ask(T.back, T.mine(T.num(r.answered)), T.yes, T.no)) return enter(true); $('name').focus(); return; }
  $('msg').textContent = !r ? T.nonet : T.errs[r.err] || T.failed;
}

// ---------- exam ----------
function begin(r) {
  token = r.token || token; name = r.name || ''; away = Math.max(away, r.away || 0); qs = r.questions; chapters = r.chapters; endAt = performance.now() + r.left; sent = r.ans;
  [...r.ans].forEach((c, i) => { if (c !== '-') ans[i] = c; });
  phase = 'exam'; keep();
  $('gate').hidden = true; $('exam').hidden = false;
  $('grid').innerHTML = qs.map((_, i) => `<button data-i="${i}">${T.num(i + 1)}</button>`).join('');
  stayAwake(); show(Math.max(-1, ...Object.keys(ans).map(Number)) + 1);   // carry on after the last answered question
  tick(); ticker = setInterval(tick, 500); beat = setInterval(() => save(true), 25000);
  if (document.hidden) leave();
}
async function stayAwake() { try { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { if (phase === 'exam' && !document.hidden) setTimeout(stayAwake, 500); }); } catch {} }
function tick() {
  const left = endAt - performance.now(); $('time').textContent = T.num(hms(left)); $('time').classList.toggle('low', left < 600000);
  if (left <= 0) end('time');
}
function counts() { $('count').textContent = T.count(total(), qs.length);
  [...$('grid').children].forEach((b, i) => { b.className = (ans[i] ? 'on' : '') + (i === cur ? ' here' : ''); b.setAttribute('aria-label', T.qlabel(i + 1, ans[i])); }); }
function show(i) {
  cur = Math.max(0, Math.min(qs.length - 1, i)); const q = qs[cur];
  $('where').innerHTML = `${T.where(cur + 1, qs.length)}<br>${chapters[q.c]}`;
  $('q').innerHTML = tex(q.q);
  $('opts').innerHTML = q.o.map((o, k) => `<button class="opt" data-k="${'abcd'[k]}"><span class="bub">${T.abc[k]}</span><span>${tex(o)}</span></button>`).join('');
  paint(); $('omr').classList.remove('open'); $('prev').disabled = !cur; $('next').disabled = cur === qs.length - 1; scrollTo(0, 0);
}
function paint() {
  const a = ans[cur]; $('opts').classList.toggle('locked', !!a);
  [...$('opts').children].forEach(b => { b.disabled = !!a; b.classList.toggle('inked', b.dataset.k === a); });
  $('lock').textContent = a ? T.final(T.abc['abcd'.indexOf(a)]) : ''; counts();
}
$('opts').onclick = e => { const b = e.target.closest('.opt'); if (!b || ans[cur] || phase !== 'exam') return; ans[cur] = b.dataset.k; keep(); paint(); $('next').focus({ preventScroll: true }); save(); };
$('next').onclick = () => show(cur + 1); $('prev').onclick = () => show(cur - 1);
$('all').onclick = () => { $('omr').classList.add('open'); $('close').focus(); }; $('close').onclick = () => $('omr').classList.remove('open');
$('grid').onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); };
$('finish').onclick = () => { const n = qs.length - total();
  dialog(`<h1>${T.sure}</h1><p>${T.blank(n)} ${T.noreturn}</p><div class="row"><button class="main" id="stay">${T.stay}</button><button id="yes">${T.submit}</button></div>`);
  $('stay').onclick = () => $('veil').hidden = true; $('yes').onclick = () => end('student'); $('stay').focus(); };
function dialog(h) { $('box').innerHTML = h; $('veil').hidden = false; }

// Every answer goes to the server straight away; the regular call also shows the page is still open.
async function save(ping) {
  if (phase !== 'exam') return; if (saving) { dirty = true; return; }
  const fresh = {}; for (const i in ans) if (sent[i] === '-') fresh[i] = ans[i];
  if (!ping && !Object.keys(fresh).length) return;
  saving = true; dirty = false; let ok = false;
  try { const r = await api({ do: 'save', token, ans: fresh, away, bye: out }, 25000);
    if (phase !== 'exam') return;
    if (!r.ok) return end(r.time === false ? 'student' : 'time');
    ok = true; sent = r.ans; endAt = performance.now() + r.left; $('net').hidden = true;
    let news = false; [...sent].forEach((c, i) => { if (c !== '-' && ans[i] !== c) { ans[i] = c; news = true; } }); if (news) { keep(); paint(); }   // answered on another device
  } catch { if (phase === 'exam') $('net').hidden = false; } finally { saving = false; }
  if (!ok) setTimeout(() => save(true), 5000); else if (dirty) save();
}

// ---------- leaving: nothing ends, the answers are saved and the student can come back ----------
function leave() {
  if (phase !== 'exam' || out) return; out = true; away++; keep();
  // a beacon is delivered by the browser even while the page is being closed
  try { navigator.sendBeacon(window.EXAM_API, new Blob([JSON.stringify({ exam: window.EXAM || 'physics', do: 'save', token, ans, away, bye: true })], { type: 'text/plain;charset=utf-8' })); } catch {}
}
function back() { if (phase !== 'exam' || !out) return; out = false; stayAwake(); save(true); }   // also corrects the clock after the phone slept
document.addEventListener('visibilitychange', () => document.hidden ? leave() : back());
addEventListener('pagehide', leave); addEventListener('pageshow', () => { if (!document.hidden) back(); });
for (const ev of ['copy', 'cut', 'contextmenu', 'dragstart']) document.addEventListener(ev, e => { if (phase === 'exam') e.preventDefault(); });

async function end(why) {
  if (phase !== 'exam') return; phase = 'ended';
  clearInterval(ticker); clearInterval(beat); keep(why);
  const body = { do: 'submit', token, ans, away, why };
  $('veil').hidden = true; $('exam').hidden = true; $('end').hidden = false;
  $('endn').textContent = T.count(total(), qs.length);
  $('endp').textContent = T.why[why] + ' ' + T.teacher;
  try { wake && wake.release(); } catch {}
  $('sent').textContent = T.sending;
  for (;;) try { const r = await api(body); if (!r.ok && r.err !== 'gone') throw 0; clear(); $('sent').textContent = T.got; return; }
    catch { $('sent').textContent = T.wait; await wait(4000); }
}
gate();
})();
