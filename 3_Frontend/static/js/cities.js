// cities.js : one Users table, stored in two city databases
(() => {
  const { esc, n, calm } = BW;
  let root, $, $$, data = null, users = [], split = false, visit = 0, tl, timer;

  const city = (css, name, base) => `<section class="city ${css}" aria-label="${name}"><h2 class="num">${name}</h2>
    <p>Database ${base}<span class="cnt"></span></p><div class="slots"></div></section>`;
  const check = css => `<article class="check ${css}"><svg viewBox="0 0 20 20" aria-hidden="true"><path/></svg><div><h2></h2><p>Checking</p></div><strong></strong></article>`;
  const html = `
  <div class="stage">
    <i class="slab l"></i><i class="slab k2"></i>
    ${city('lhr', 'Lahore', 'BidWar_Lahore')}
    <section class="main" aria-label="Main site"><h2>Users</h2><p>Reading the table</p><div class="slots"></div></section>
    ${city('khi', 'Karachi', 'BidWar_Karachi')}
    <ul class="rows" aria-label="Users"></ul>
  </div>
  <div class="strip"><h1>One table, two cities</h1><p>Each city stores its own rows. A view puts them together with UNION ALL.</p>
    <button class="btn" disabled>Send rows to cities</button></div>
  <div class="proof">
    <div class="checks">${check('full')}${check('apart')}</div>
    <article class="copy"><header><h2>Copies of categories</h2><p>One block is one category row</p></header><dl></dl></article>
  </div>`;

  // rows of a check: empty = passed
  function drawCheck(css, c, title, good, bad, how) {
    const el = $('.check.' + css), ids = c.rows.map(r => r.UserID).join(', ');
    el.classList.toggle('no', !c.passed);
    el.querySelector('path').setAttribute('d', c.passed ? 'M1 11l6 6L19 3' : 'M2 2l16 16M18 2L2 18');
    el.querySelector('h2').textContent = title;
    el.querySelector('p').innerHTML = `${c.passed ? good : bad + ': ' + esc(ids)}. <span>${how} gives ${c.rows.length} ${c.rows.length === 1 ? 'row' : 'rows'}.</span>`;
    el.querySelector('strong').textContent = c.passed ? 'Passed' : 'Failed';
  }
  function drawCopies(c) {
    const line = (name, kind, count) => `<div class="${count < c.main_site ? 'part' : ''}"><dt>${name}<span>${kind}</span></dt><dd><i class="cells" aria-hidden="true">${
      Array.from({ length: Math.max(c.main_site, count) }, (_, i) => `<b class="${i < count ? 'on' : ''}"></b>`).join('')}</i><b class="num">${n(count)}</b></dd></div>`;
    $('dl').innerHTML = line('Main site', 'original', c.main_site) + line('Lahore', c.lahore_full === c.main_site ? 'full copy' : 'copy not complete', c.lahore_full)
      + line('Karachi', c.karachi_full === c.main_site ? 'full copy' : 'copy not complete', c.karachi_full) + line('Karachi', 'partial, main ones only', c.karachi_partial);
  }

  const slots = count => '<i></i>'.repeat(count);
  function drawRows() {
    const inside = id => r => r.UserID === id;
    // one token for each stored row; a user in no city stays in the main table
    const stored = [...data.lahore.map((r, i) => ({ ...r, site: 'lhr', i })), ...data.karachi.map((r, i) => ({ ...r, site: 'khi', i }))];
    const lost = users.filter(u => !stored.some(inside(u.UserID))).map(u => ({ ...u, site: 'none' }));
    const list = [...stored, ...lost].map(r => ({ ...r, at: users.findIndex(inside(r.UserID)) })).sort((a, b) => a.UserID - b.UserID);
    $('.main .slots').innerHTML = slots(users.length);
    $('.lhr .slots').innerHTML = slots(data.lahore.length);
    $('.khi .slots').innerHTML = slots(data.karachi.length);
    $('.lhr .cnt').textContent = `${data.lahore.length} rows`;
    $('.khi .cnt').textContent = `${data.karachi.length} rows`;
    $('.rows').innerHTML = list.map(r => `<li class="${r.site}" data-site="${r.site}" data-i="${r.i ?? 0}" data-at="${Math.max(r.at, 0)}"><b>${r.UserID}</b><strong>${esc(r.UserName)}</strong><span>${esc(r.City)}</span></li>`).join('');
  }

  // where a token must stand: on its slot in the city or in the main table
  function spot(li, out) {
    const box = out && li.dataset.site !== 'none' ? $('.' + li.dataset.site + ' .slots') : $('.main .slots');
    const slot = box.children[out && li.dataset.site !== 'none' ? li.dataset.i : li.dataset.at];
    let x = 0, y = 0;                     // offsets are not changed by running animations
    for (let e = slot; e && !e.classList.contains('stage'); e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { x, y };
  }
  function place() { $$('.rows li').forEach(li => gsap.set(li, spot(li, split))); }

  function title(out, joined) {
    $('.main h2').textContent = joined ? 'vw_AllSites' : 'Users';
    $('.main p').textContent = joined ? `View: ${data.all_sites.length} rows from both cities` : out ? 'Each city has a copy of its own rows' : `Main site, ${users.length} rows`;
    $('.main').classList.toggle('view', joined);
    $('.strip .btn').textContent = out ? 'Bring them together' : 'Send rows to cities';
  }

  // send = rows fly to the cities, join = rows fly back into the view
  function move(out) {
    clearTimeout(timer);
    if (tl) tl.kill();
    split = out;
    $('.stage').classList.toggle('out', out);
    title(out, !out);
    const list = $$('.rows li');
    if (calm) return place();
    tl = gsap.timeline();
    if (!out) tl.from($('.main h2'), { yPercent: 50, opacity: 0, duration: .5, ease: 'power3.out', clearProps: 'all' }, 0);
    list.forEach((li, i) => {
      const to = spot(li, out), at = i * .09;
      // x and y have different speeds, so the row flies on a curve
      tl.to(li, { x: to.x, duration: .75, ease: out ? 'power3.inOut' : 'power2.inOut' }, at)
        .to(li, { y: to.y, duration: .75, ease: out ? 'power2.in' : 'power3.out' }, at)
        .to(li, { scale: 1.07, duration: .3, yoyo: true, repeat: 1, ease: 'sine.inOut' }, at + .05);
    });
  }

  async function load(animate) {
    const v = visit;
    const [u, s] = await Promise.all([BW.api('/api/users', undefined, animate && 'The full Users table'), BW.api('/api/sites', undefined, animate && 'Read both cities and check them')]);
    if (v !== visit) return;
    users = u.users; data = s; split = false;
    if (tl) tl.kill();
    drawRows(); drawCopies(s.categories);
    drawCheck('full', s.completeness, 'Complete', 'No user is missing', 'Missing users', 'Users EXCEPT vw_AllSites');
    drawCheck('apart', s.disjointness, 'Disjoint', 'No user is in both cities', 'Users in both cities', 'Lahore INTERSECT Karachi');
    $('.stage').classList.remove('out'); title(false, false); place();
    $('.strip .btn').disabled = false;
    if (!animate || calm) return;
    tl = gsap.timeline()
      .from($$('.rows li'), { opacity: 0, duration: .3, stagger: .05 }, .2)
      .from($$('.check strong'), { scale: 1.7, opacity: 0, duration: .35, stagger: .15, ease: 'power4.in', clearProps: 'all' }, .7)
      .from($$('dl b.on'), { scale: 0, duration: .3, stagger: .012, clearProps: 'all' }, .3);
    // show the idea once without a click
    timer = setTimeout(() => { if (tl) tl.progress(1); move(true); }, 1700);
  }

  function init(el) {
    root = el; $ = s => root.querySelector(s); $$ = s => [...root.querySelectorAll(s)];
    $('.strip .btn').onclick = () => { if (tl) tl.progress(1); move(!split); };
    new ResizeObserver(() => { if (!data) return; if (tl) tl.progress(1); place(); }).observe($('.stage'));
    addEventListener('bw-reset', () => { if (BW.current === 'cities') { clearTimeout(timer); load(false).catch(e => BW.toast(e.message, true)); } });
  }
  async function enter() {
    visit++;
    if (!calm) {
      gsap.from($('.slab.l'), { xPercent: -100, duration: .8, ease: 'expo.out', clearProps: 'transform' });
      gsap.from($('.slab.k2'), { xPercent: 100, duration: .8, ease: 'expo.out', clearProps: 'transform' });
      gsap.from($$('.city>h2,.city>p'), { opacity: 0, y: 24, duration: .6, delay: .25, stagger: .06, ease: 'power3.out', clearProps: 'all' });
    }
    try { await load(true); }
    catch (e) { $('.main p').textContent = e.message; if (!data) $$('.check p').forEach(p => p.textContent = 'Not checked, the data could not be read.'); }
  }
  function leave() {
    visit++; clearTimeout(timer);
    if (tl) tl.progress(1).kill();
    const all = $$('.slab,.city>h2,.city>p,.main h2');
    gsap.killTweensOf(all); gsap.set(all, { clearProps: 'all' });
  }
  BW.page('cities', { title: 'City Sites', html, init, enter, leave });
})();
