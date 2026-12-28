const $ = id => document.getElementById(id);
const tex = t => t.replace(/\\\(([\s\S]*?)\\\)/g, (_, m) => katex.renderToString(m, { throwOnError: false }));
// text/plain keeps this a "simple" request, which Google Apps Script accepts from another site
async function api(body, ms = 40000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(window.EXAM_API, { method: 'POST', body: JSON.stringify({ exam: window.EXAM || 'physics', ...body }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', signal: c.signal });
    const j = await r.json(); if (j.err === 'busy') throw new Error('busy'); return j; } finally { clearTimeout(t); }
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const hms = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), p = n => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
