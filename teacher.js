(() => {
let pin = '', timer;
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const when = t => new Date(t).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
$('login').onsubmit = e => { e.preventDefault(); pin = $('pin').value; load(); };
async function load() {
  clearTimeout(timer); let r;
  try { r = await api({ do: 'teacher', pin, full: true }); } catch { $('msg').textContent = 'No connection. Trying again…'; timer = setTimeout(load, 5000); return; }
  if (!r.ok) { $('msg').textContent = r.err === 'locked' ? 'Too many wrong codes. Wait 10 minutes.' : 'That teacher code is not right.'; return; }
  $('msg').textContent = ''; $('login').hidden = true; $('out').hidden = false; draw(r);
  if (r.state !== 'done') timer = setTimeout(load, 20000);
}
function draw(r) {
  const o = $('out'), link = location.href.replace(/teacher\.html.*$/, '');
  if (r.state === 'closed') { o.innerHTML = '<p>The exam is closed. Change “Exam open” to yes in the Settings tab of your Google Sheet.</p>'; return; }
  if (r.state === 'waiting') { o.innerHTML = `<h2>Not started yet</h2><p>Send this to your student. Do not press Start yourself: it uses up the attempt.</p><p class="warn">${esc(link)}<br>Access code: <b>${esc(r.code)}</b></p><p>The student will have ${r.minutes} minutes from the moment of starting. This page updates by itself.</p>`; return; }
  if (r.state === 'running') { o.innerHTML = `<h2>${esc(r.name)} is taking the exam</h2><p class="big">${r.answered} / ${r.count}</p><p>answered. Time left: ${hms(r.left)}. Started ${when(r.started)}.</p><p>Clicked outside the exam window: ${r.away} time${r.away === 1 ? '' : 's'}.</p>${r.quiet > 90000 ? `<p class="warn">No signal from the student's device for ${Math.round(r.quiet / 60000)} min. The connection may be down. After 10 minutes without a signal the exam is submitted.</p>` : ''}`; return; }
  const a = r.marks.all, pc = x => Math.round(100 * x.score / x.n), lv = { S: 'Standard', M: 'Medium', T: 'Tough' };
  const row = (n, x) => `<tr class="${pc(x) < 50 ? 'weak' : ''}"><td>${n}</td><td class="n">${x.n}</td><td class="n">${x.right}</td><td class="n">${x.wrong}</td><td class="n">${x.blank}</td><td class="n">${x.score}</td><td class="n">${pc(x)}%</td></tr>`;
  const head = '<thead><tr><th></th><th class="n">Qs</th><th class="n">Correct</th><th class="n">Wrong</th><th class="n">Blank</th><th class="n">Score</th><th class="n">%</th></tr></thead>';
  o.innerHTML = `<h2>${esc(r.name)}</h2><p class="big">${a.score} / ${a.n}</p><p>${a.right} correct, ${a.wrong} wrong${r.neg ? ` (−${r.neg} each)` : ""}, ${a.blank} blank.</p>
  <p>Started ${when(r.started)}, finished ${when(r.finished)}.<br>How it ended: <b>${esc(r.why)}</b>.<br>Clicked outside the exam window: ${r.away} time${r.away === 1 ? '' : 's'}.</p>
  <h2>By chapter</h2><p>Shaded rows are below 50%. Revise those first.</p><div class="scroll"><table>${head}<tbody>${Object.keys(r.marks.ch).map(c => row(`${c}. ${r.chapters[c]}`, r.marks.ch[c])).join('')}</tbody></table></div>
  <h2>By difficulty</h2><div class="scroll"><table>${head}<tbody>${['S', 'M', 'T'].map(l => row(lv[l], r.marks.lv[l])).join('')}</tbody></table></div>
  <h2>Every question</h2><div class="tabs">${[['wrong', 'Wrong'], ['blank', 'Blank'], ['all', 'All']].map(([k, t]) => `<button data-f="${k}">${t}</button>`).join('')}</div><div id="rev"></div>
  <h2>Another attempt</h2><p>This removes the lock so the exam can be taken once more. The score above stays in the Results tab of your Google Sheet.</p><button id="again">Allow one more attempt</button> <span id="sure" hidden>Are you sure? <button id="yes" class="main">Yes, allow it</button></span><p class="msg" id="rmsg"></p>`;
  const list = f => { o.querySelectorAll('[data-f]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
    $('rev').innerHTML = r.review.map((q, i) => { const g = 'abcd'.indexOf(r.ans[i]), k = g < 0 ? 'blank' : g === q.a ? 'right' : 'wrong'; if (f !== 'all' && f !== k) return '';
      return `<div class="rev"><b>${i + 1}.</b> ${tex(q.q)}<ol>${q.o.map((t, j) => `<li class="${j === q.a ? 'r' : j === g ? 'w' : ''}">${tex(t)}${j === q.a ? ' (correct)' : ''}${j === g ? ' (student’s answer)' : ''}</li>`).join('')}</ol><div>${tex(q.x)}</div></div>`; }).join('') || '<p>None.</p>'; };
  o.querySelectorAll('[data-f]').forEach(b => b.onclick = () => list(b.dataset.f)); list('wrong');
  $('again').onclick = () => $('sure').hidden = false;
  $('yes').onclick = async () => { $('yes').disabled = true; try { const x = await api({ do: 'reset', pin }); if (!x.ok) throw 0; load(); } catch { $('rmsg').textContent = 'That did not work. Try again.'; $('yes').disabled = false; } };
}
})();
