// home.js : Live Auctions page. One lot is on the stage, all others are in the grid.
(() => {
  const FIRST = 9;                                   // lot shown first
  const ORDER = [7, 1, 3, 5, 2, 4, 8, 6, 10, 9];     // order of the cards
  const FOCUS = { 7: '60% 50%', 1: '35% 50%', 4: '100% 50%', 8: '60% 50%' };   // best part of each photo
  const { esc, n } = BW, ease = 'expo.out';
  const rs = v => `<span class="rs">Rs</span><span class="v">${n(v)}</span>`;
  const plural = (c, w) => c + ' ' + w + (c === 1 ? '' : 's');

  let $, root, clock, tl, tick, poll;
  let lots = {}, users = [], slots = [], bids = [], ends = {};   // data from the database
  let id = null, bidsOf = null, shown = {};          // lot on the stage, owner of bids[], text on the board
  let visit = 0, change = 0, swapping = false, busy = false, dirty = false, told = false;

  const left = a => Math.max(0, Math.round((ends[a.AuctionID] - performance.now()) / 1000));
  const state = a => a.Status !== 'Live' ? a.Status : left(a) > 0 ? 'Live' : 'Over';
  const price = a => a.CurrentBid || a.StartPrice;

  const html = `
  <section class="hero"><div class="cone"></div>
    <h1></h1>
    <div class="hang"><div class="lamp"><i class="arm"></i><i class="bar"></i></div>
      <div class="frame"><div class="pic"><img alt=""></div></div>
      <strong class="seal" hidden></strong>
      <div class="plaque"><i>Lot</i><span class="num lotno"></span><small class="cnt"></small></div></div>
    <div class="load" role="status"><p>Opening the auction hall</p><button class="again" hidden>Try again</button></div>
  </section>
  <section class="board" aria-label="Scoreboard">
    <div><span class="k pricek">Current bid</span><div class="num cur">${rs(0)}</div></div>
    <div><span class="k clockk">Bidding closes in</span><div class="clock" role="timer"></div></div>
    <div><span class="k topk">Highest bidder</span><div class="num clip"><span class="top"></span></div></div>
    <form novalidate>
      <div class="fld"><span class="k msg" role="status"></span>
        <div class="row"><label class="amt"><span>Rs</span><input inputmode="numeric" autocomplete="off" maxlength="13" aria-label="Your bid in rupees"></label>
          <label class="who"><b></b><small></small><select aria-label="Who is bidding"></select></label></div></div>
      <button class="bid">Place bid</button>
    </form>
  </section>
  <p class="closed" hidden><span>No auction is open now. Open Show SQL and press Reset demo to start again.</span><button class="again">Open Show SQL</button></p>
  <div class="gh"><h2>Live auctions</h2><a href="#battle">See what happens when two bids collide</a></div>
  <section class="grid" aria-label="Other lots"></section>
  <section class="more">
    <div class="hist"><h2>Bid history</h2><p class="about"></p><ol></ol></div>
    <div class="close"><h2>When time is over</h2>
      <p>The database takes every finished auction, one by one, with a cursor. The winner pays and the seller gets the money in one transaction: both happen, or nothing happens.</p>
      <div class="acts"><button class="btn red endnow">End this auction now</button><button class="btn sweep">Close finished auctions</button></div>
      <p class="k note" role="status"></p><div class="out"></div></div>
  </section>`;

  // ---------- Data ----------
  function keep(list) {
    for (const a of list) {
      const end = performance.now() + a.seconds_left * 1000, old = ends[a.AuctionID];
      if (old == null || Math.abs(old - end) > 1500) ends[a.AuctionID] = end;   // small differences would make the clock jump
      lots[a.AuctionID] = a;
    }
  }
  // Read everything again. quiet = the 5 second refresh, it does not write in the SQL drawer
  async function load(quiet) {
    const v = visit, c = change, want = id || FIRST;
    const [list, one, people] = await Promise.all([
      BW.api('/api/auctions', undefined, quiet ? '' : 'All auctions with the next minimum bid'),
      BW.api('/api/auctions/' + want, undefined, quiet ? '' : 'The lot on the stage and its bids'),
      quiet && users.length ? null : BW.api('/api/users')]);
    if (v !== visit || (quiet && c !== change)) return false;    // the page or the data changed while we waited
    lots = {}; keep(list.auctions); keep([one.auction]);
    if (people) { users = people.users; drawUsers(); }
    if (!id) {
      id = want;
      const all = list.auctions.map(a => a.AuctionID), place = x => (ORDER.indexOf(x) + 1) || 99;
      slots = all.filter(x => x !== id).sort((a, b) => place(a) - place(b));
      drawGrid();
    }
    if (want === id) { drawBids(one.bids, want); }
    draw();
    return true;
  }
  async function loadBids() {
    const v = visit, want = id;
    try {
      const r = await BW.api('/api/auctions/' + want, undefined, 'The lot on the stage and its bids');
      if (v !== visit || want !== id) return;
      keep([r.auction]); drawBids(r.bids, want); draw();
    } catch (e) { if (v === visit && want === id) $('.about').textContent = e.message; }
  }

  // ---------- Title: find the line breaks that give the biggest letters ----------
  const pen = document.createElement('canvas').getContext('2d');
  function wide(text) { pen.font = '900 100px "Big Shoulders Display"'; return pen.measureText(text.toUpperCase()).width / 100 - .012 * text.length; }
  function splits(w) {
    if (w.length < 2) return [w];
    return splits(w.slice(1)).flatMap(r => [[w[0], ...r], [w[0] + ' ' + r[0], ...r.slice(1)]]);
  }
  function fitTitle() {
    if (!id || !lots[id]) return;
    const h1 = $('h1'), hero = $('.hero'), phone = getComputedStyle(h1).position === 'static';
    const W = phone ? h1.clientWidth : $('.hang').offsetLeft - 46;
    const H = phone ? W * 1.1 : hero.clientHeight;
    let best = { size: 0 };
    for (const lines of splits(lots[id].ItemName.split(' '))) {
      const w = Math.max(...lines.map(wide)), tall = H * .553 * 2 / Math.max(2, lines.length);
      // as in the design, the last letter may touch the frame a little
      const size = !phone && w * tall <= W * 1.035 ? tall : Math.min(tall, (W - (phone ? 2 : 24)) / w);
      if (size > best.size + .5) best = { size, lines };
    }
    h1.style.fontSize = best.size + 'px'; h1.style.left = 56 - best.size * .0355 + 'px';
    if (!phone) h1.style.top = (H - best.size * .835 * best.lines.length) / 2 + 'px';
    const text = best.lines.join('|');
    if (h1.dataset.t !== text) { h1.dataset.t = text; h1.innerHTML = best.lines.map(l => `<span><b>${esc(l)}</b></span>`).join(' '); }
  }

  // ---------- Drawing ----------
  function setText(sel, t) { const e = $(sel); if (e.textContent !== t) e.textContent = t; }
  function fitTop() { const t = $('.top'), room = t.parentNode.clientWidth; t.style.fontSize = Math.min(1, room / (wide(t.textContent) * 73 * 1.03)) + 'em'; }
  function roll(name) {
    const t = $('.top'), put = () => { t.textContent = name; fitTop(); };
    gsap.killTweensOf(t);
    if (BW.calm || !t.textContent) { put(); gsap.set(t, { yPercent: 0 }); return; }
    gsap.timeline().to(t, { yPercent: -120, duration: .22, ease: 'power2.in', onComplete: put })
      .fromTo(t, { yPercent: 120 }, { yPercent: 0, duration: .6, ease, immediateRender: false });
  }

  function draw() {
    if (!swapping) drawStage();
    slots.forEach(fillCard);
    const open = Object.values(lots).some(a => state(a) === 'Live');
    $('.closed').hidden = open;
    setText('.gh h2', open ? 'Live auctions' : 'Auctions are closed');
  }

  // Hero and scoreboard. Only changed parts are touched, so typing is never disturbed.
  function drawStage() {
    const a = lots[id]; if (!a) return;
    const tip = Object.values(lots).some(x => state(x) === 'Live') ? 'Choose another lot' : 'Reset demo to start again';
    const s = state(a), live = s === 'Live', name = a.HighestBidder, isNew = shown.id !== id;
    if (isNew) {
      const img = $('.pic img'); img.src = `/static/images/${a.ItemID}.jpg`; img.alt = a.Description;
      setText('.lotno', String(id)); fitTitle();
      dirty = told = false;
    }
    setText('.cnt', a.TotalBids ? plural(a.TotalBids, 'bid') + ' placed' : 'No bid yet');
    setText('.pricek', s === 'Sold' ? 'Sold for' : a.CurrentBid ? 'Current bid' : 'Start price');
    setText('.topk', s === 'Sold' ? 'Won by' : 'Highest bidder');
    setText('.clockk', live ? 'Bidding closes in' : s === 'Over' ? 'Time is over' : 'Bidding is closed');
    if (shown.price !== price(a)) BW.count($('.cur .v'), shown.price || 0, price(a), 800);
    if (shown.name !== name) roll(name);
    clock.set(live ? left(a) : 0);

    const seal = $('.seal'), was = seal.hidden ? '' : seal.textContent, now = s === 'Over' ? 'Time over' : live ? '' : s;
    if (was !== now) {
      seal.hidden = !now; seal.textContent = now; seal.className = 'seal ' + s.toLowerCase();
      if (now && !BW.calm) gsap.fromTo(seal, { scale: 1.8, opacity: 0, rotation: -7 }, { scale: 1, opacity: 1, rotation: -7, duration: .45, ease: 'power4.out', delay: isNew ? .8 : 0 });
    }
    const input = $('.amt input');
    if (!dirty || !live) { const next = live ? n(a.NextMinBid) : n(price(a)); if (input.value !== next) input.value = next; }
    fitAmount();
    input.disabled = $('select').disabled = !live;
    $('.bid').disabled = !live || busy;
    setText('.bid', live ? 'Place bid' : s === 'Over' ? 'Time over' : s);
    if (!live) say(s === 'Over' ? 'Time is over, no more bids' : s === 'Sold' ? 'Sold. ' + tip : 'Not sold. ' + tip);
    else if (!told) say('Your bid, minimum Rs ' + n(a.NextMinBid));

    setText('.about', `${a.ItemName}. ${a.Description}. Sold by ${a.Seller}, ${a.SellerCity}.`);
    $('.endnow').disabled = !live || busy; $('.sweep').disabled = busy;
    shown = { id, price: price(a), name };
  }
  function say(text, tone = '') { setText('.msg', text); $('.msg').className = 'k msg ' + tone; }
  function fitAmount() { const i = $('.amt input'); i.style.fontSize = Math.min(52, (i.clientWidth - 4) / (wide(i.value || '0') + .02)) + 'px'; }

  function drawUsers() {
    const s = $('select'), old = s.value || users[0]?.UserID;
    s.innerHTML = users.map(u => `<option value="${u.UserID}">${esc(u.UserName)}, ${esc(u.City)}, Rs ${n(u.Balance)}</option>`).join('');
    s.value = old; drawWho();
  }
  function drawWho() {
    const u = users.find(x => x.UserID == $('select').value); if (!u) return;
    setText('.who b', u.UserName); setText('.who small', 'Rs ' + n(u.Balance)); fitAmount();
  }

  function drawGrid() {
    $('.grid').innerHTML = slots.map((x, i) => `<button type="button" class="card" data-i="${i}"><span class="ph"><img alt=""></span>
      <span class="in"><i></i><strong></strong><span class="num">${rs(0)}</span><small></small></span></button>`).join('') +
      `<a class="card duel" href="#battle"><strong>Two bids, one moment</strong><span>Open the bid battle</span></a>`;
  }
  function fillCard(lot, i) {
    const a = lots[lot], c = $('.grid').children[i]; if (!a || !c) return;
    const s = state(a), v = c.querySelector('.v'), p = price(a);
    const small = s === 'Sold' ? 'Sold to ' + a.HighestBidder : s === 'Unsold' ? 'Unsold' : s === 'Over' ? 'Time is over'
      : a.TotalBids ? `${a.HighestBidder}, ${plural(a.TotalBids, 'bid')}` : 'Start, no bid yet';
    if (c.dataset.lot !== String(lot)) {
      c.dataset.lot = lot; c.dataset.p = p; v.textContent = n(p);
      const img = c.querySelector('img'); img.src = `/static/images/${a.ItemID}.jpg`; img.style.objectPosition = FOCUS[a.ItemID] || '50%';
      c.querySelector('i').textContent = 'Lot ' + lot; c.querySelector('strong').textContent = a.ItemName;
    } else if (+c.dataset.p !== p) { BW.count(v, +c.dataset.p, p); c.dataset.p = p; }
    c.classList.toggle('shut', s !== 'Live');
    const e = c.querySelector('small'); if (e.textContent !== small) e.textContent = small;
  }

  function drawBids(list, lot) {
    const ol = $('.hist ol'), old = bids, same = bidsOf === lot;
    if (same && old.length === list.length && (old[0] || {}).BidID === (list[0] || {}).BidID && ol.children.length) return;
    bids = list; bidsOf = lot;
    const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    ol.innerHTML = list.slice(0, 8).map((b, i) => `<li${i ? '' : ' class="best"'}><span class="num">${esc(b.UserName)}</span><span>${esc(b.City)}</span><time>${esc(when(b.BidTime))}</time><span class="num">${rs(b.Amount)}</span></li>`).join('')
      + (list.length > 8 ? `<li class="none">These are the last 8 of ${list.length} bids.</li>` : '')
      || '<li class="none">No bid yet. The first bid must be the start price or more.</li>';
    if (BW.calm) return;
    const fresh = same ? list.filter(b => !old.some(o => o.BidID === b.BidID)).length : 0, rows = [...ol.children];
    if (fresh && fresh < list.length) {              // new rows push the old ones down
      gsap.from(rows, { y: -fresh * rows[0].offsetHeight, duration: .7, ease, clearProps: 'transform' });
      gsap.from(rows.slice(0, fresh), { opacity: 0, duration: .5 });
    } else gsap.from(rows, { opacity: 0, y: 16, duration: .5, stagger: .04, ease, clearProps: 'all' });
  }

  // ---------- Motion ----------
  function spark() { const h = $('.hero'); h.classList.remove('spark'); void h.offsetWidth; h.classList.add('spark'); }   // lamp flicker
  function stageIn(t, at) {
    spark();
    return t.fromTo($('.hang'), { y: -$('.hero').clientHeight, rotation: -2.5 }, { y: 0, duration: .95, ease }, at)
      .to($('.hang'), { rotation: 0, duration: 1.3, ease: 'elastic.out(1,.45)' }, at + .3)
      .fromTo(root.querySelectorAll('h1 b'), { yPercent: 104 }, { yPercent: 0, duration: .95, stagger: .1, ease }, at + .05);
  }
  function intro() {
    if (BW.calm) { $('.hero').classList.add('spark'); return; }
    if (tl) tl.kill();
    tl = stageIn(gsap.timeline(), .15)
      .fromTo(root.querySelectorAll('.board>div,.board .fld,.board .bid'), { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: .7, stagger: .07, ease, clearProps: 'opacity,transform' }, .4)
      .fromTo(root.querySelectorAll('.card'), { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: .7, stagger: .05, ease, clearProps: 'opacity,transform' }, .6);
  }
  // Put another lot on the stage. The old one takes its place in the grid.
  function feature(i) {
    const next = slots[i], card = $('.grid').children[i];
    if (!lots[next] || busy) return;
    settle();                                        // a swap may still be moving
    slots[i] = id; id = next; swapping = true;
    new Image().src = `/static/images/${lots[next].ItemID}.jpg`;
    loadBids();
    if (scrollY > 30) scrollTo({ top: 0, behavior: BW.calm ? 'auto' : 'smooth' });
    fillCard(slots[i], i);
    const land = () => { swapping = false; draw(); };
    if (BW.calm) return land();
    gsap.fromTo(card.children, { opacity: 0, x: -26 }, { opacity: 1, x: 0, duration: .6, stagger: .08, ease, clearProps: 'opacity,transform' });
    $('.hero').classList.remove('spark');
    tl = gsap.timeline()
      .to(root.querySelectorAll('h1 b'), { yPercent: -104, duration: .34, stagger: .05, ease: 'power3.in' }, 0)
      .to($('.hang'), { y: -$('.hero').clientHeight, rotation: 2, duration: .42, ease: 'power3.in' }, 0)
      .call(() => { land(); tl = stageIn(gsap.timeline(), 0); });
  }
  function settle() {                                // finish running motion at once
    for (let k = 0; k < 2 && tl; k++) { const t = tl; tl = null; t.progress(1).kill(); }
  }
  function shake(el) { if (!BW.calm) gsap.fromTo(el, { x: -9 }, { x: 0, duration: .6, ease: 'elastic.out(1.4,.25)', clearProps: 'transform' }); }

  // ---------- Actions ----------
  async function placeBid(e) {
    e.preventDefault();
    if (busy || swapping || !lots[id]) return;
    const amount = Number($('.amt input').value.replace(/\D/g, '')), v = visit;
    if (!amount) { told = true; say('Type an amount first.', 'bad'); shake($('.row')); return $('.amt input').focus(); }
    busy = true; $('.bid').disabled = true;
    let ok = false, text;
    try {
      const r = await BW.api('/api/bid', { auction_id: id, user_id: Number($('select').value), amount }, 'Place a bid');
      ok = true; text = r.message;
    } catch (err) { text = err.message; }            // the message of the database
    busy = false; change++;
    if (v !== visit) return;
    told = true; say(text, ok ? 'good' : 'bad');
    if (ok) dirty = false; else shake($('.row'));
    try { await load(true); } catch { }
    if (v === visit) draw();
  }

  async function run(work) {                         // shared by the two closing buttons
    if (busy) return;
    const v = visit; busy = true; draw(); $('.out').innerHTML = ''; note('Working');
    try { await work(() => v === visit); } catch (e) { if (v === visit) note(e.message, 'bad'); }
    busy = false; change++;
    if (v === visit) draw();
  }
  function note(t, tone = '') { setText('.note', t); $('.note').className = 'k note ' + tone; }

  const endNow = () => run(async here => {
    const r = await BW.api('/api/end-now', { auction_id: id }, 'End the time of this auction');
    change++;
    if (!here()) return;
    await load(true); if (here()) note(r.message + ' Now close it.', 'good');
  });
  const sweep = () => run(async here => {
    const before = (await BW.api('/api/users')).users;
    const r = await BW.api('/api/close-expired', {}, 'Close finished auctions with a cursor');
    change++;
    if (!here()) return;
    const after = (await BW.api('/api/users')).users;
    if (!here()) return;
    users = after; drawUsers();
    await load(true); if (!here()) return;
    if (!r.messages.length) return note('No finished auction was found. End one first.');
    note('The database answered:', 'good');
    // show whose money moved, from the balance before and after
    const moved = after.map(u => [u, before.find(b => b.UserID === u.UserID)]).filter(([u, b]) => b && b.Balance !== u.Balance);
    $('.out').innerHTML = `<ul>${r.messages.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` + moved.map(([u, b]) =>
      `<p><strong>${esc(u.UserName)}</strong><span>${u.Balance < b.Balance ? 'paid' : 'received'} Rs ${n(Math.abs(u.Balance - b.Balance))}, balance now</span><span class="num">${rs(b.Balance)}</span></p>`).join('');
    root.querySelectorAll('.out p .v').forEach((el, i) => BW.count(el, moved[i][1].Balance, moved[i][0].Balance, 1200));
    if (!BW.calm) gsap.from($('.out').querySelectorAll('li,p'), { opacity: 0, x: -20, duration: .5, stagger: .12, ease, clearProps: 'all' });
  });

  // ---------- Page ----------
  function loading(text, bad) { $('.load').hidden = !text; $('.load p').textContent = text || ''; $('.load button').hidden = !bad; root.classList.toggle('wait', !!text); }
  function wake() {                                  // timers run only while the page is open
    clearInterval(tick); clearInterval(poll);
    tick = setInterval(() => {
      const a = lots[id]; if (!a || swapping) return;
      if (state(a) === 'Live') clock.set(left(a)); else if ($('.bid').textContent === 'Place bid') draw();
    }, 1000);
    poll = setInterval(() => { if (!busy && !document.hidden) load(true).catch(() => { }); }, 5000);
  }
  async function enter() {
    const v = ++visit;
    if (id) { loading(''); intro(); wake(); load().catch(e => v === visit && BW.toast(e.message, true)); return; }
    loading('Opening the auction hall');
    try {
      await document.fonts.load('900 100px "Big Shoulders Display"').catch(() => { });
      const ok = await load();
      if (!ok || v !== visit) return;
      loading(''); fitTitle(); fitTop(); fitAmount(); intro(); wake();
    } catch (e) { if (v === visit) loading(e.message, true); }
  }

  BW.page('home', {
    title: 'Live Auctions', html,
    init(r) {
      root = r; $ = s => root.querySelector(s); clock = BW.clock($('.clock'));
      $('.grid').onclick = e => { const c = e.target.closest('button.card'); if (c) feature(+c.dataset.i); };
      $('form').onsubmit = placeBid;
      $('.endnow').onclick = endNow; $('.sweep').onclick = sweep;
      $('.load button').onclick = enter;
      $('.closed button').onclick = () => document.getElementById('sqlbtn').click();
      $('select').onchange = () => { told = false; drawWho(); draw(); };
      $('.amt input').oninput = e => {               // write commas while typing, keep the cursor in place
        const i = e.target, after = i.value.slice(i.selectionStart).replace(/\D/g, '').length;
        const d = i.value.replace(/\D/g, '').slice(0, 10); i.value = d ? n(d) : '';
        let at = i.value.length; for (let k = after; k > 0 && at > 0;) if (/\d/.test(i.value[--at])) k--;
        i.setSelectionRange(at, at); dirty = true; told = false; fitAmount();
        if (lots[id]) say('Your bid, minimum Rs ' + n(lots[id].NextMinBid));
      };
      addEventListener('resize', () => { if (BW.current === 'home' && id) { fitTitle(); fitTop(); fitAmount(); } });
      addEventListener('bw-reset', () => {
        change++; dirty = told = false; note(''); $('.out').innerHTML = '';
        if (BW.current === 'home') load().catch(e => BW.toast(e.message, true));
      });
    },
    enter,
    leave() { visit++; clearInterval(tick); clearInterval(poll); settle(); }
  });
})();
