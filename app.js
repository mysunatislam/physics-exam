(() => {
// Wording. A page in another language sets window.T before this file loads.
const T = Object.assign({
  abc: 'abcd', num: String,
  closed: 'This exam is not open yet. Ask your teacher.',
  facts: i => `<span><b>${i.count}</b> questions</span><span><b>${i.minutes}</b> minutes</span><span><b>+1</b> for each correct answer</span>`,
  neg: n => n ? `Each wrong answer loses ${n} mark. A blank answer loses nothing.` : 'There is no penalty for a wrong answer.',
  tries: n => n > 1 ? `<b>${n} attempts for each student.</b> Leaving or submitting ends an attempt.` : '<b>One attempt for each student.</b> After you leave or submit, you cannot start again.',
  retry: 'Could not reach the exam server. Trying again…', starting: 'Starting…', start: 'Start the exam', nonet: 'No connection. Check the internet and press Start again.',
  errs: { code: 'That access code is not right. Check it with your teacher.', locked: 'Too many wrong codes. Wait 10 minutes, then try again.', used: 'This name has already taken the exam. If it was not you, write your full name, or ask your teacher.', closed: 'This exam is not open.' }, failed: 'Could not start. Try again.',
  count: (n, t) => `${n} of ${t} answered`, qlabel: (n, a) => `Question ${n}, ${a ? 'answered' : 'not answered'}`, where: (n, t) => `<b>Question ${n}</b> of ${t}`, final: a => `Answer (${a}) is final.`,
  sure: 'Submit now?', blank: n => n ? `${n} question${n > 1 ? 's are' : ' is'} still blank.` : 'You have answered every question.', noreturn: 'You cannot return to the exam after submitting.', stay: 'Keep working', submit: 'Submit the exam',
  back: 'Return to the exam', outside: 'You clicked outside the exam. It will be submitted in', secs: n => n + ' s', now: 'Return now',
  why: { exit: 'You left the exam page, so your exam was submitted.', time: 'The time is up.', student: 'Well done for finishing.' }, teacher: 'Your teacher will get the result.',
  sending: 'Sending your answers. Keep this page open…', got: 'Your answers have been received. You can close this page.', wait: 'No connection. Keep this page open until your answers are sent.'
}, window.T);
const AWAY_LIMIT = 10;                       // seconds the window may lose focus while still visible
const KEY = (window.EXAM || 'physics') + '-exam-unsent';
let phase = 'gate', token, qs, chapters, ans = {}, sent = '', cur = 0, endAt, away = 0, wake, awayTimer, saving = false, dirty = false, ticker, beat;
const total = () => Object.keys(ans).length;
const keep = why => { try { localStorage.setItem(KEY, JSON.stringify({ token, ans, away, why })); } catch {} };
const clear = () => { try { localStorage.removeItem(KEY); } catch {} };

// ---------- entry ----------
async function gate() {
  let left; try { left = JSON.parse(localStorage.getItem(KEY)); } catch {}
  for (;;) try {
    if (left) { await api({ do: 'submit', ...left }); clear(); left = null; }   // answers stranded by an offline exit
    const i = await api({ do: 'info' });
    if (!i.ok) throw 0;
    if (i.state !== 'open') { $('facts').textContent = T[i.state]; return; }
    $('facts').innerHTML = T.facts(i);
    $('negrule').textContent = T.neg(i.neg); $('tryrule').innerHTML = T.tries(i.tries);
    $('inapp').hidden = !/FBAN|FBAV|FB_IAB|Instagram|Line\//.test(navigator.userAgent);
    $('entry').hidden = false; return;
  } catch { $('facts').textContent = T.retry; await wait(4000); }
}
$('form').onsubmit = async e => {
  e.preventDefault(); if (phase !== 'gate') return;
  phase = 'starting'; $('go').disabled = true; $('go').textContent = T.starting; $('msg').textContent = '';
  token = token || [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
  let r; for (let n = 0; n < 4 && !r; n++) try { r = await api({ do: 'start', token, name: $('name').value.trim(), code: $('code').value, device: navigator.userAgent }); } catch { await wait(1500); }
  if (r && r.ok) return begin(r);
  phase = 'gate'; $('go').disabled = false; $('go').textContent = T.start;
  $('msg').textContent = !r ? T.nonet : T.errs[r.err] || T.failed;
};

// ---------- exam ----------
function begin(r) {
  qs = r.questions; chapters = r.chapters; endAt = performance.now() + r.left; sent = r.ans;
  [...r.ans].forEach((c, i) => { if (c !== '-') ans[i] = c; });
  phase = 'exam'; keep('exit');
  $('gate').hidden = true; $('exam').hidden = false;
  $('grid').innerHTML = qs.map((_, i) => `<button data-i="${i}">${T.num(i + 1)}</button>`).join('');
  history.pushState({ exam: 1 }, '');
  stayAwake(); show(0); tick(); ticker = setInterval(tick, 500); beat = setInterval(() => save(true), 25000);
  if (document.visibilityState === 'hidden') leave(); else if (!document.hasFocus()) blurred();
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
$('opts').onclick = e => { const b = e.target.closest('.opt'); if (!b || ans[cur] || phase !== 'exam') return; ans[cur] = b.dataset.k; keep('exit'); paint(); $('next').focus({ preventScroll: true }); save(); };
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
  try { const r = await api({ do: 'save', token, ans: fresh, away }, 25000);
    if (phase !== 'exam') return;
    if (r.ok) { ok = true; sent = r.ans; endAt = performance.now() + r.left; $('net').hidden = true; } else return end('time');
  } catch { if (phase === 'exam') $('net').hidden = false; } finally { saving = false; }
  if (!ok) setTimeout(() => save(true), 5000); else if (dirty) save();
}

// ---------- leaving = submitting ----------
function leave() { if (phase === 'exam') end('exit'); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
addEventListener('pagehide', leave); document.addEventListener('freeze', leave);
addEventListener('beforeunload', e => { if (phase === 'exam') { e.preventDefault(); e.returnValue = ''; } });
addEventListener('popstate', () => { if (phase === 'exam') { history.pushState({ exam: 1 }, ''); $('finish').click(); } });
function blurred() {
  if (phase !== 'exam' || awayTimer) return; away++; let n = AWAY_LIMIT;
  const draw = () => dialog(`<h1>${T.back}</h1><p>${T.outside}</p><p class="big">${T.secs(n)}</p><div class="row"><button class="main">${T.now}</button></div>`);
  draw(); awayTimer = setInterval(() => { if (document.hasFocus()) return back(); if (--n <= 0) leave(); else draw(); }, 1000);
}
function back() { if (!awayTimer) return; clearInterval(awayTimer); awayTimer = null; if (phase === 'exam') $('veil').hidden = true; }
addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) blurred(); }, 200)); addEventListener('focus', back);
$('veil').addEventListener('pointerdown', () => { if (awayTimer) { window.focus(); back(); } });
for (const ev of ['copy', 'cut', 'contextmenu', 'dragstart']) document.addEventListener(ev, e => { if (phase === 'exam') e.preventDefault(); });

async function end(why) {
  if (phase !== 'exam') return; phase = 'ended';
  clearInterval(ticker); clearInterval(beat); clearInterval(awayTimer); awayTimer = null; keep(why);
  const body = { exam: window.EXAM || 'physics', do: 'submit', token, ans, away, why };
  // a beacon is delivered by the browser even while the page is being closed
  if (why === 'exit') try { navigator.sendBeacon(window.EXAM_API, new Blob([JSON.stringify(body)], { type: 'text/plain;charset=utf-8' })); } catch {}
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
