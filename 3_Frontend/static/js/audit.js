// audit.js : the log that the triggers write, and a try to delete bids
(() => {
  const { esc, n, calm } = BW;
  // which trigger writes which kind of row (file 07_Triggers.sql)
  const TYPES = {
    'NEW BID': ['New bid', 'trg_LogNewBid', 'new'],
    'PRICE CHANGE': ['Price change', 'trg_LogPriceChange', 'price'],
    'DELETE BLOCKED': ['Delete blocked', 'trg_StopBidDelete', 'del'] };
  let root, $, log = null, filter = '', auctions = [], bids = [], busy = false, timer, tl, visit = 0;

  const html = `
  <div class="stage">
    <div class="slab"><b class="num" aria-hidden="true">Delete</b></div>
    <i class="gate" aria-hidden="true"></i>
    <strong class="stamp" aria-hidden="true">Blocked</strong>
    <form class="try">
      <label for="au-lot">Choose an auction</label>
      <select id="au-lot"><option>Loading auctions</option></select>
      <button class="btn" disabled>Delete its bids</button>
    </form>
    <section class="bids" aria-label="Bids of this auction">
      <h2></h2><ol></ol><p class="say" role="status"></p>
    </section>
    <div class="pic"><div class="lamp"><i class="arm"></i><i class="bar"></i></div><div class="frame"><div><img alt=""></div></div></div>
  </div>
  <div class="strip"><h1>Audit log</h1><p>Triggers write every row here. Nobody types it.</p>
    <div class="tabs" role="group" aria-label="Show only"></div></div>
  <div class="book" tabindex="0" role="region" aria-label="Audit log rows"><table>
    <thead><tr><th>No.</th><th>What happened</th><th>Auction</th><th>User</th><th class="amt">Amount in Rs</th><th class="by">Written by trigger</th><th class="at">Time</th></tr></thead>
    <tbody><tr class="note"><td colspan="7">Reading the log</td></tr></tbody></table></div>`;

  function time(t) {
    const d = new Date(t);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB');
  }
  function amount(r) {
    if (r.ActionType === 'PRICE CHANGE') return `<s>${n(r.OldAmount)}</s><i class="arrow" role="img" aria-label="changed to"></i><b>${n(r.NewAmount)}</b>`;
    return `<b>${n(r.NewAmount ?? r.OldAmount ?? 0)}</b>`;
  }
  function row(r) {
    const [name, trigger, css] = TYPES[r.ActionType] || [r.ActionType, '', ''];
    return `<tr class="${css}" data-id="${r.LogID}"><td class="no">${r.LogID}</td><td class="what"><span>${esc(name)}</span></td>
      <td class="lot"><i>Lot ${r.AuctionID}</i> ${esc(r.ItemName)}</td><td class="who">${esc(r.UserName || 'No bidder')}</td>
      <td class="amt">${amount(r)}</td><td class="by">${esc(trigger)}</td><td class="at">${time(r.ChangedAt)}</td></tr>`;
  }

  function drawTabs() {
    const list = [['', log.length >= 100 ? 'Newest' : 'All', log.length], ...Object.entries(TYPES).map(([k, t]) => [k, t[0], log.filter(r => r.ActionType === k).length])];
    const old = $('.tabs').children;
    if (old.length) { list.forEach(([k, t, c], i) => { old[i].firstChild.textContent = t + ' '; old[i].lastChild.textContent = c; old[i].setAttribute('aria-pressed', k === filter); }); return; }
    $('.tabs').innerHTML = list.map(([k, t, c]) => `<button type="button" data-k="${k}" aria-pressed="${k === filter}">${t} <b>${c}</b></button>`).join('');
  }

  // fresh = how many new rows are on top. They slide in and push the old rows down.
  function drawLog(fresh = 0) {
    const rows = log.filter(r => !filter || r.ActionType === filter);
    const body = $('tbody');
    gsap.killTweensOf(body.children);
    body.innerHTML = rows.map(row).join('') || '<tr class="note"><td colspan="7">No rows of this kind yet.</td></tr>';
    drawTabs();
    if (calm || !rows.length) return;
    const all = [...body.children].slice(0, 16);
    if (!fresh) { gsap.from(all, { opacity: 0, y: 14, duration: .4, stagger: .025, ease: 'power3.out', clearProps: 'all' }); return; }
    const added = all.slice(0, Math.min(fresh, 7)), h = all[0].offsetHeight;
    gsap.from(all.slice(fresh), { y: -h * Math.min(fresh, 6), duration: .6, ease: 'power3.out', clearProps: 'all' });
    gsap.from(added.reverse(), { xPercent: -101, duration: .6, stagger: { amount: Math.min(.45, added.length * .12) }, ease: 'power4.out', clearProps: 'all' });
  }

  async function loadLog(title) {
    const v = visit, data = await BW.api('/api/log', undefined, title);
    if (v !== visit) return;
    const known = new Set((log || []).map(r => r.LogID)), first = !log;
    const fresh = data.log.filter(r => !known.has(r.LogID));
    const kept = data.log.length - fresh.length;
    if (!first && !auctions.length && !busy) loadAuctions().catch(() => {});   // the first try failed
    if (!first && !fresh.length && data.log.length === log.length) return;
    log = data.log;
    drawLog(first || !kept ? 0 : fresh.filter(r => !filter || r.ActionType === filter).length);
    if (!first && !busy && fresh.length) loadAuctions().catch(() => {});   // someone placed a bid
  }

  async function loadAuctions(title) {
    const v = visit, data = await BW.api('/api/auctions', undefined, title);
    if (v !== visit || busy) return;
    auctions = data.auctions;
    const pick = $('select'), old = +pick.value;
    pick.innerHTML = auctions.map(a => `<option value="${a.AuctionID}">${esc(a.ItemName)}, ${a.TotalBids} ${a.TotalBids === 1 ? 'bid' : 'bids'}</option>`).join('');
    // start with the auction that has the most bids
    pick.value = old || auctions.reduce((a, b) => b.TotalBids > a.TotalBids ? b : a, auctions[0]).AuctionID;
    await loadBids(!old);
  }

  async function loadBids(animate) {
    const v = visit, id = +$('select').value, a = auctions.find(x => x.AuctionID === id);
    if (!a) return;
    const data = await BW.api('/api/auctions/' + id);
    if (v !== visit || busy || id !== +$('select').value) return;
    const same = JSON.stringify(data.bids) === JSON.stringify(bids) && !animate;
    bids = data.bids;
    $('.btn').disabled = !bids.length;
    if (same) return;
    $('.pic img').src = `/static/images/${a.ItemID}.jpg`; $('.pic img').alt = a.ItemName;
    $('.bids h2').textContent = a.ItemName;
    say(bids.length ? '' : 'This auction has no bids, so there is nothing to delete.');
    $('.stage').classList.remove('done');
    drawBids();
    if (!calm) gsap.from([$('.bids h2'), ...$('ol').children], { opacity: 0, x: 40, duration: .5, stagger: .06, ease: 'power3.out', clearProps: 'all' });
  }

  function drawBids() {
    const more = bids.length - 4;
    $('ol').innerHTML = bids.slice(0, more > 0 ? 3 : 4).map(b => `<li><b>${esc(b.UserName)}</b><span class="num"><span class="rs">Rs</span>${n(b.Amount)}</span><em>Still here</em></li>`).join('')
      + (more > 0 ? `<li class="more">and ${more + 1} older bids</li>` : '');
  }
  function say(text, bad) { const p = $('.say'); p.textContent = text; p.classList.toggle('bad', !!bad); }

  // put every moving part of the stage back
  function calmStage() {
    if (tl) tl.kill();
    tl = null;
    gsap.set([$('.slab'), $('.gate'), $('.stamp'), $('.stage'), ...$('ol').children], { clearProps: 'transform,opacity,visibility' });
  }

  async function tryDelete(e) {
    e.preventDefault();
    if (busy || !bids.length) return;
    busy = true;
    const v = visit, id = +$('select').value, button = $('.btn');
    button.disabled = $('select').disabled = true;
    calmStage(); $('.stage').classList.remove('done');
    say('The DELETE is on its way.');
    // step 1: the garnet slab pulls back while SQL Server works
    if (!calm) tl = gsap.timeline().to($('.slab'), { xPercent: -22, duration: .5, ease: 'power2.inOut' });
    try {
      const before = (await BW.api('/api/auctions/' + id)).bids.length;    // count just before the DELETE
      const [r] = await Promise.all([BW.api('/api/try-delete', { auction_id: id }, 'Try to delete bids'), BW.wait(calm ? 0 : 520)]);
      if (v !== visit) return;
      bids = r.bids;
      const safe = bids.length >= before && r.new_log.length > 0;
      if (safe) await block();
      if (v !== visit) return;
      drawBids();
      if (safe) {
        $('.stage').classList.add('done');
        const count = r.new_log.length;
        say(`SQL Server says: “${r.message}” ${before} ${before === 1 ? 'bid' : 'bids'} before, ${bids.length} after. ${count} new ${count === 1 ? 'row' : 'rows'} in the log.`);
      } else { calmStage(); say(`The trigger did not stop this. ${before} bids before, ${bids.length} after.`, true); }
      if (filter && filter !== 'DELETE BLOCKED') filter = '';
      $('.book').scrollTop = 0;
      await loadLog();
    } catch (err) { if (v === visit) { calmStage(); say(err.message, true); } }
    finally { busy = false; $('select').disabled = false; button.disabled = !bids.length; }
  }

  // step 2: the brass gate (the trigger) drops and the slab hits it
  function block() {
    if (calm) return;
    const rows = [...$('ol').children];
    tl = gsap.timeline()
      .set([$('.gate'), $('.stamp')], { visibility: 'visible' })
      .fromTo($('.gate'), { yPercent: -101 }, { yPercent: 0, duration: .2, ease: 'power4.in' }, 0)
      .to($('.slab'), { xPercent: 4.4, duration: .22, ease: 'power4.in' }, .1)
      .to($('.gate'), { x: 12, duration: .05, yoyo: true, repeat: 3 }, .32)
      .fromTo($('.stage'), { x: 0 }, { keyframes: { x: [0, 14, -11, 7, -4, 0], y: [0, -6, 5, -3, 2, 0] }, duration: .42, ease: 'none' }, .32)
      .fromTo(rows, { x: 0 }, { keyframes: { x: [0, 26, -8, 0] }, duration: .5, stagger: .03, ease: 'power2.out' }, .32)
      .to($('.slab'), { xPercent: 0, duration: .8, ease: 'elastic.out(1,.55)' }, .37)
      .fromTo($('.stamp'), { scale: 2.4, opacity: 0, rotation: -14 }, { scale: 1, opacity: 1, rotation: -7, duration: .28, ease: 'power4.in' }, .72);
    return Promise.race([tl.then(), BW.wait(1400)]);
  }

  function init(el) {
    root = el; $ = s => root.querySelector(s);
    $('.try').onsubmit = tryDelete;
    $('select').onchange = () => { calmStage(); loadBids(true).catch(e => say(e.message, true)); };
    $('.tabs').onclick = e => { const b = e.target.closest('button'); if (!b || !log) return; filter = b.dataset.k; $('.book').scrollTop = 0; drawLog(); };
    addEventListener('bw-reset', () => { if (BW.current === 'audit' && !busy) { calmStage(); $('.stage').classList.remove('done'); refresh().catch(() => {}); } });
  }
  function refresh(first) {
    return Promise.all([loadLog(first && 'Read the audit log'), loadAuctions(first && 'Read the auctions')]);
  }
  async function enter() {
    visit++; clearInterval(timer);
    timer = setInterval(() => { if (!busy && !document.hidden) loadLog().catch(() => {}); }, 5000);
    if (!calm) gsap.from($('.slab'), { xPercent: -60, duration: .9, ease: 'expo.out', clearProps: 'transform' });
    try { await refresh(true); }
    catch (e) { if (!log) $('tbody').innerHTML = `<tr class="note"><td colspan="7">The log could not be read. ${esc(e.message)}</td></tr>`; say(e.message, true); }
  }
  function leave() {
    visit++; clearInterval(timer); calmStage();
    if (busy) say('');
    gsap.killTweensOf([...root.querySelectorAll('.slab,.bids h2,.bids li,tbody tr')]);
    gsap.set(root.querySelectorAll('.slab,.bids h2,.bids li,tbody tr'), { clearProps: 'all' });
  }
  BW.page('audit', { title: 'Audit Log', html, init, enter, leave });
})();
