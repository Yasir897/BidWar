// core.js : shared parts of the BidWar website (router, API calls, SQL drawer, clock)
const BW = (() => {
  const $ = id => document.getElementById(id);
  const pages = {}, logs = {}, ready = {};
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let current = null, moving = false, toastTimer;

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const n = v => Number(v).toLocaleString('en-US');
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // Call the backend. body = POST. title = also show the SQL in the drawer.
  async function api(path, body, title) {
    const page = current;
    let res, data;
    try {
      res = await fetch(path, body === undefined ? {} : {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      data = await res.json();
    } catch { throw new Error('The server is not answering. Is app.py running?'); }
    if (!data.ok) throw new Error(data.error);
    if (title && data.sql) sql(title, data.sql, page);
    return data;
  }

  // Remember one SQL text for a page. The same title replaces the old one.
  function sql(title, text, page = current) {
    const list = logs[page] = (logs[page] || []).filter(x => x.title !== title);
    list.unshift({ title, text });
    if (list.length > 8) list.pop();
    if (page === current) { drawSql(); ping(); }
  }
  function ping() { const b = $('sqlbtn'); b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping'); }
  const WORDS = /(--[^\n]*)|('[^']*')|\b(SELECT|TOP|FROM|WHERE|AND|OR|JOIN|LEFT|INNER|ON|AS|ORDER|GROUP|BY|DESC|CASE|WHEN|THEN|ELSE|END|EXEC|EXECUTE|USER|REVERT|DELETE|UPDATE|SET|INSERT|INTO|CREATE|DROP|NONCLUSTERED|INDEX|INCLUDE|STATISTICS|IO|EXCEPT|INTERSECT|COUNT|IN|IS|NOT|NULL)\b/g;
  const paint = t => { let out = '', at = 0;
    for (const m of t.matchAll(WORDS)) { out += esc(t.slice(at, m.index));
      out += m[1] ? `<em>${esc(m[1])}</em>` : m[2] ? `<q>${esc(m[2])}</q>` : `<b>${m[3]}</b>`; at = m.index + m[0].length; }
    return out + esc(t.slice(at)); };
  function drawSql() {
    const list = logs[current] || [];
    $('sqllist').innerHTML = list.length ? list.map(x => `<article><h3>${esc(x.title)}</h3><pre>${paint(x.text)}</pre></article>`).join('')
      : '<article><h3>Nothing has run on this page yet.</h3></article>';
  }
  function drawer(open) { $('drawer').classList.toggle('open', open); $('sqlbtn').setAttribute('aria-expanded', open); if (open) $('sqlclose').focus(); }

  function toast(message, bad) {
    const t = $('toast'); t.textContent = message; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = bad ? 'bad' : '', 4200);
  }

  // Count a number from a to b inside an element
  function count(el, a, b, ms = 700) {
    if (calm || a === b) { el.textContent = n(b); return; }
    const o = { v: a }; gsap.killTweensOf(el._c || {}); el._c = o;
    gsap.to(o, { v: b, duration: ms / 1000, ease: 'power3.out', onUpdate: () => el.textContent = n(Math.round(o.v)) });
  }

  // Flip clock: const c = BW.clock(element); c.set(seconds)
  function clock(el) {
    const digit = '<div class="d"><i class="u"></i><i class="l"></i><i class="u fu"></i><i class="l fl"></i></div>';
    el.innerHTML = [0, 1, 2].map(() => digit + digit).join('<u>:</u>');
    const D = [...el.querySelectorAll('.d')];
    return { set(s) {
      s = Math.max(0, Math.floor(s));
      const t = [Math.min(99, s / 3600 | 0), (s / 60 | 0) % 60, s % 60].map(v => String(v).padStart(2, '0')).join('');
      D.forEach((d, i) => { const old = d.dataset.v, v = t[i]; if (old === v) return; d.dataset.v = v;
        const [u, l, fu, fl] = d.children; clearTimeout(d.tm); u.textContent = fl.textContent = v; d.classList.remove('go');
        if (old == null || calm) { l.textContent = v; return; }
        l.textContent = fu.textContent = old; void d.offsetWidth; d.classList.add('go');
        d.tm = setTimeout(() => { l.textContent = v; d.classList.remove('go'); }, 460); });
    } };
  }

  function page(name, def) { pages[name] = def; }

  function show(name) {
    const old = pages[current];
    if (old && old.leave) old.leave($('p-' + current));
    current = name;
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'p-' + name));
    document.querySelectorAll('.links a').forEach(a => { const on = a.hash === '#' + name; a.classList.toggle('on', on);
      on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    const def = pages[name], root = $('p-' + name);
    document.title = 'BidWar: ' + def.title;
    scrollTo(0, 0); drawSql();
    if (!ready[name]) { ready[name] = true; root.innerHTML = def.html || ''; if (def.init) def.init(root); }
    if (def.enter) Promise.resolve(def.enter(root)).catch(e => toast(e.message, true));
  }

  async function go() {
    if (moving) return;
    const name = location.hash.slice(1) || 'home';
    if (!pages[name] || name === current) return;
    drawer(false);
    if (!current || calm) { show(name); return go(); }
    moving = true;
    const [a, b] = $('wipe').children;
    gsap.set('#wipe', { visibility: 'visible' });
    await gsap.timeline().fromTo(a, { xPercent: -130, skewX: -16 }, { xPercent: 0, x: 0, duration: .42, ease: 'power3.in' })
      .fromTo(b, { xPercent: -130, skewX: -16 }, { xPercent: 0, x: 0, duration: .42, ease: 'power3.in' }, .1);
    show(name); gsap.set(a, { xPercent: 130 });
    gsap.to(b, { xPercent: 130, duration: .6, ease: 'power3.inOut', onComplete: () => gsap.set('#wipe', { visibility: 'hidden' }) });
    moving = false; go();
  }

  function start() {
    $('sqlbtn').onclick = () => drawer(!$('drawer').classList.contains('open'));
    $('sqlclose').onclick = () => { drawer(false); $('sqlbtn').focus(); };
    addEventListener('keydown', e => { if (e.key === 'Escape' && $('drawer').classList.contains('open')) { drawer(false); $('sqlbtn').focus(); } });
    // A button is disabled while it works. Give it the keyboard focus back afterwards.
    let last = null;
    $('app').addEventListener('click', e => last = e.target.closest('button'));
    new MutationObserver(() => { if (last && !last.disabled && last.isConnected && document.activeElement === document.body) last.focus({ preventScroll: true }); })
      .observe($('app'), { subtree: true, attributeFilter: ['disabled'] });
    $('reset').onclick = async e => {
      const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = Date.now(); b.textContent = 'Click again to reset'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Reset demo'; }, 3500); return; }
      if (Date.now() - b.dataset.sure < 500) return;      // a double click is not a yes
      b.disabled = true;
      try { const r = await api('/api/reset', {}, 'Reset all demo data'); toast(r.message); dispatchEvent(new Event('bw-reset')); }
      catch (err) { toast(err.message, true); } finally { b.disabled = false; }
    };
    addEventListener('hashchange', go); go();
  }
  return { api, sql, page, toast, count, clock, esc, n, wait, calm, start, get current() { return current; } };
})();
