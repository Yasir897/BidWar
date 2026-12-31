// speed.js : the same search without the index and with the index
(() => {
  const { esc, n, calm } = BW;
  const FLAG = 'bw-index-off';       // remembered in the browser while the index is dropped
  const HINT = 'Jumps straight to the right page';
  let root, $, $$, hasIndex = null, busy = false, visit = 0, work = Promise.resolve(), total = 0;
  const where = () => total ? `in ${n(total)} old bids` : 'in the old bids';
  let walls, results = [null, null], tween;

  const pane = (css, icon, name, hint) => `<article class="pane ${css}">
    <header><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${icon}"/></svg><h2>${name}</h2><p>${hint}</p></header>
    <div class="wall"><canvas role="img" aria-label="Not run yet"></canvas><p class="idle">Not run yet</p></div>
    <div class="end"><div><span class="k">Logical reads (pages)</span><div class="num big">–</div></div>
      <div class="side"><span class="k">Rows found</span><div class="num rows">–</div></div>
      <div class="side"><span class="k">Time (varies)</span><div class="num ms">–</div></div>
      <strong class="op"></strong></div></article>`;

  const html = `
  <form class="ask" novalidate>
    <h1><label for="sp-no">Find bidder</label> <input id="sp-no" value="777" inputmode="numeric" autocomplete="off" maxlength="9" aria-describedby="sp-msg"></h1>
    <p id="sp-msg" role="status">in the old bids</p>
    <button class="btn">Start the race</button>
  </form>
  <div class="strip"><ol class="steps">
    <li><button type="button">Drop index</button></li><li><button type="button">Search without it</button></li>
    <li><button type="button">Create index</button></li><li><button type="button">Search with it</button></li></ol>
    <p class="state" role="status">Checking the index</p></div>
  <div class="res">${pane('un', 'M2 2l16 16M18 2L2 18', 'No index', 'Every page of the table is read')}
    ${pane('sa', 'M1 11l6 6L19 3', 'With index', HINT)}</div>`;

  // ---------- wall of cells: one cell = one logical read ----------
  // quiet = pages of the other search, drawn dark to show what was not touched
  function makeWall(canvas, colors) {
    const s = { total: 0, quiet: 0, lit: 0 };
    s.draw = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!w) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      const c = canvas.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
      const most = Math.max(s.total, s.quiet);
      if (!most) return;
      // find the biggest cell that lets every page fit
      let cols = 1;
      while (Math.ceil(most / cols) * (w / cols) > h) cols++;
      const p = w / cols, gap = p > 7 ? 2 : p > 3 ? 1 : 0;
      for (let i = 0; i < most; i++) {
        const x = (i % cols) * p, y = Math.floor(i / cols) * p, on = i < s.lit;
        const head = on && s.lit < s.total && s.lit - i < cols;
        c.fillStyle = head ? '#fff6ea' : on ? colors.on : colors.off;
        c.fillRect(x, y, p - gap, p - gap);
      }
    };
    return s;
  }

  function numbers(i, r) {
    const p = $$('.pane')[i];
    p.querySelector('.idle').textContent = r ? '' : 'Not run yet';
    p.querySelector('.rows').textContent = r ? n(r.row_count) : '–';
    p.querySelector('.ms').innerHTML = r ? (r.time_ms < 10 ? r.time_ms : r.time_ms.toFixed(1)) + '<small> ms</small>' : '–';
    p.querySelector('.op').innerHTML = r ? esc(r.operator).replace('Index ', 'Index&nbsp;') : '';
    p.querySelector('.big').textContent = r ? '0' : '–';
    p.querySelector('canvas').setAttribute('aria-label', r ? `${r.logical_reads} pages read` : 'Not run yet');
  }
  function lit(i, count) {
    walls[i].lit = count; walls[i].draw();
    $$('.big')[i].textContent = results[i].logical_reads == null ? '?' : n(count);
  }

  // Show results. Both searches read pages at the same pace, so the smaller one ends first.
  function play(list) {
    if (tween) tween.kill();
    $('.sa header p').textContent = HINT;
    const [a, b] = results, reads = i => results[i]?.logical_reads || 0;
    walls[0].total = reads(0); walls[1].total = reads(1); walls[1].quiet = reads(0);
    list.forEach(i => { numbers(i, results[i]); lit(i, 0); });
    if (a && b) walls[1].draw();
    const most = Math.max(...list.map(reads)), v = visit;
    const finish = () => { list.forEach(i => { lit(i, reads(i)); $$('.pane')[i].classList.add('hit'); }); if (a && b) verdict(); };
    list.forEach(i => $$('.pane')[i].classList.remove('hit'));
    if (calm || !most) { finish(); return Promise.resolve(); }
    const o = { v: 0 }, shown = {};
    return new Promise(done => {
      tween = gsap.to(o, { v: most, duration: Math.min(3, .5 + most / 130), ease: 'none', onUpdate() {
        list.forEach(i => { const c = Math.min(reads(i), Math.ceil(o.v));
          if (shown[i] === c) return;
          shown[i] = c; lit(i, c);
          if (c === reads(i)) $$('.pane')[i].classList.add('hit'); });
      }, onComplete() { if (v === visit) finish(); done(); }, onInterrupt: done });
    });
  }
  function verdict() {
    const [a, b] = results;
    if (!a?.logical_reads || !b?.logical_reads) return;
    const times = a.logical_reads / b.logical_reads;
    if (times <= 1) return;
    $('.state').innerHTML = `<b>${n(times < 10 ? times.toFixed(1) : Math.round(times))} times</b> fewer pages`;
    $('.sa header p').textContent = 'The dark pages were never needed';
    if (!calm) gsap.from($('.state b'), { scale: 1.8, opacity: 0, duration: .4, ease: 'power4.in', clearProps: 'all' });
  }
  function clear() {
    if (tween) tween.kill();
    results = [null, null]; $('.sa header p').textContent = HINT;
    walls.forEach((w, i) => { w.total = w.quiet = w.lit = 0; w.draw(); numbers(i, null); $$('.pane')[i].classList.remove('hit'); });
    showIndex();
  }

  // ---------- index ----------
  function setIndex(on) {
    hasIndex = on;
    on ? localStorage.removeItem(FLAG) : localStorage.setItem(FLAG, '1');
    showIndex();
  }
  function showIndex() {
    if (!root) return;
    $('.state').textContent = hasIndex == null ? 'Checking the index' : hasIndex ? 'The index exists' : 'The index is missing now';
    lock();
  }
  function lock() {
    $('.btn').disabled = busy || hasIndex == null;
    $('input').disabled = busy;
    // drop and "search with" need the index, the other two need it gone
    $$('.steps button').forEach((b, i) => b.disabled = busy || hasIndex == null || (i === 0 || i === 3 ? !hasIndex : hasIndex));
  }
  // Make sure the index is there again. Try twice.
  async function restore() {
    for (let i = 0; i < 2; i++) {
      try {
        const s = await BW.api('/api/speed/status');
        if (!s.index_exists) await BW.api('/api/speed/index', { action: 'create' });
        setIndex(true);
        return true;
      } catch { await BW.wait(400); }
    }
    return false;
  }

  // ---------- the four steps ----------
  const bidder = () => {
    const v = $('input').value.trim();
    if (!/^\d+$/.test(v)) throw new Error('Type a bidder number, for example 777.');
    return +v;
  };
  async function step(i) {
    const li = $$('.steps li')[i];
    li.className = 'now';
    try {
      if (i === 0 || i === 2) {
        const drop = i === 0;
        if (drop) localStorage.setItem(FLAG, '1');      // before the call, in case the page closes
        const r = await BW.api('/api/speed/index', { action: drop ? 'drop' : 'create' }, drop ? 'Drop the index' : 'Create the index');
        setIndex(r.index_exists);
      } else {
        const r = await BW.api('/api/speed/run', { bidder_no: bidder() }, i === 1 ? 'Search without the index' : 'Search with the index');
        if (r.index_exists !== (i === 3)) {           // another tab or SSMS changed it
          setIndex(r.index_exists);
          throw new Error('The index was changed somewhere else. Try again.');
        }
        results[i === 1 ? 0 : 1] = r;
      }
      li.className = 'ok';
    } catch (e) { li.className = ''; throw e; }
  }
  function message(text, bad) { const m = $('#sp-msg'); m.textContent = text; m.classList.toggle('bad', !!bad); }

  // run one job at a time; leaving the page waits for this job and then restores the index
  function job(fn) {
    if (busy) return;
    busy = true; lock();
    const v = visit;
    message(where());
    work = (async () => {
      try { await fn(v); }
      catch (e) {
        if (v === visit) message(e.message, true);
        try { setIndex((await BW.api('/api/speed/status')).index_exists); } catch { }   // read the real state again
      }
      finally { busy = false; if (v === visit) lock(); }
    })();
  }

  const race = () => job(async v => {
    bidder(); clear();
    $$('.steps li').forEach(li => li.className = '');
    const pause = () => BW.wait(calm ? 0 : 380);
    try {
      for (const i of [0, 1, 2, 3]) {
        if (v !== visit) return;
        if (i === 0 && !hasIndex) { $$('.steps li')[0].className = 'ok'; continue; }
        await Promise.all([step(i), pause()]);
      }
      if (v === visit) await play([0, 1]);
    } finally {
      // also after an error: the index must exist again
      if (!await restore() && v === visit) throw new Error('The index could not be created again. Press Create index.');
    }
  });
  const single = i => job(async v => {
    bidder();
    await step(i);
    if (v !== visit) return;
    if (i === 1) await play([0]);
    if (i === 3) await play([1]);
  });

  function init(el) {
    root = el; $ = s => root.querySelector(s); $$ = s => [...root.querySelectorAll(s)];
    const c = $$('canvas');
    walls = [makeWall(c[0], { on: '#f2a599', off: '#6a222d' }), makeWall(c[1], { on: '#eed39a', off: '#245f4b' })];
    new ResizeObserver(() => walls.forEach(w => w.draw())).observe($('.wall'));
    $('.ask').onsubmit = e => { e.preventDefault(); race(); };
    $('input').oninput = () => { if (results[0] || results[1]) clear(); $$('.steps li').forEach(li => li.className = ''); };
    $$('.steps button').forEach((b, i) => b.onclick = () => single(i));
  }
  async function enter() {
    const v = ++visit;
    lock();
    if (!calm) gsap.timeline()
      .from($('.un'), { xPercent: -100, duration: .8, ease: 'expo.out', clearProps: 'transform' }, 0)
      .from($('.sa'), { xPercent: 100, duration: .8, ease: 'expo.out', clearProps: 'transform' }, 0)
      .from($('h1'), { yPercent: 60, opacity: 0, duration: .7, ease: 'expo.out', clearProps: 'all' }, .1);
    await work;                                  // a job of the last visit may still be ending
    if (v !== visit) return;
    while (v === visit) {                        // ask again until the server answers
      try {
        const s = await BW.api('/api/speed/status', undefined, 'Is the index there?');
        if (v !== visit || busy) return;
        total = s.total_rows; message(where());
        setIndex(s.index_exists);
        if (results[0] && results[1]) play([0, 1]);
        return;
      } catch (e) {
        if (v !== visit) return;
        $('.state').textContent = 'The index could not be checked'; message(e.message, true);
        await BW.wait(3000);
      }
    }
  }
  function leave() {
    visit++;
    if (tween) tween.kill();
    gsap.killTweensOf($$('.un,.sa,h1')); gsap.set($$('.un,.sa,h1'), { clearProps: 'all' });
    if (results.some(r => !r)) clear();
    $$('.steps li').forEach(li => li.className = '');
    work = work.then(() => localStorage.getItem(FLAG) ? restore() : null);
  }

  // Closing the tab while the index is dropped: ask the server to create it again
  addEventListener('pagehide', () => {
    if (localStorage.getItem(FLAG)) navigator.sendBeacon('/api/speed/index', new Blob(['{"action":"create"}'], { type: 'application/json' }));
  });
  // ... and check once more when the website opens the next time
  if (localStorage.getItem(FLAG)) work = restore();

  BW.page('speed', { title: 'Speed Test', html, init, enter, leave });
})();
