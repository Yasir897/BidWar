// battle.js : two real SQL Server sessions bid on the same box at the same moment
(() => {
  const { n, esc, calm, wait } = BW;
  const BID = { Ali: 1500, Sara: 1200 };       // the two bids that /api/battle sends
  const PLAN = {                               // delays inside the demo, in seconds
    unsafe: { first: 2, second: 3.4 },         // Ali waits 2 s. Sara starts at 0.4 s and waits 3 s
    safe: { first: 2, second: 2.05 }           // Sara can only continue when Ali commits
  };
  const NAME = { unsafe: 'Unsafe', safe: 'Safe' };
  let root, start = 1000, busy = false, visit = 0, played = false, live = [];

  const pane = (mode, icon, text, why) => `
    <article class="pane ${mode === 'safe' ? 'sa' : 'un'}" data-mode="${mode}" data-state="empty">
      <header><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${icon}"/></svg><h3>${NAME[mode]}</h3><p>${text}</p></header>
      <div class="lanes">${['Ali', 'Sara'].map(w => `<div class="lane"><span>${w}</span><div class="tr" data-who="${w}"></div></div>`).join('')}<i class="head"></i></div>
      <div class="end"></div>
      <footer><p class="why" data-first="${why}">${why}</p><small class="time"></small><button class="only" type="button">Run only ${mode}</button></footer>
    </article>`;
  const paddle = (who, side) => `<div class="paddle ${side}"><div class="swing"><div class="disc"><small>Rs</small><span class="num">${n(BID[who])}</span></div><b class="no" aria-hidden="true">Rejected</b></div></div>`;

  const html = `
  <section class="vs">
    <div class="slab a"></div><div class="slab s"></div>
    <div class="who a"><div class="num">Ali</div><p>bids for the box</p></div>
    <div class="who s"><div class="num">Sara</div><p>bids at the same moment</p></div>
    ${paddle('Ali', 'a')}${paddle('Sara', 's')}
    <div class="box"><div class="lamp"><i class="arm"></i><i class="bar"></i></div><div class="frame"><div><img src="/static/images/10.jpg" alt="Mystery Box wrapped in pink paper with a gold ribbon"></div></div><span class="tagl">Lot 10, Mystery Box</span></div>
  </section>
  <section class="strip"><h1>Two bids, one moment</h1><p class="intro">Same two bids, with and without a lock.</p><button class="again go" type="button">Start the battle</button></section>
  <section class="res">
    ${pane('unsafe', 'M2 2l16 16M18 2L2 18', 'No lock, so both bids get through', 'Both bids can read the old price, because nobody has to wait.')}
    ${pane('safe', 'M1 11l6 6L19 3', 'UPDLOCK makes the second bid wait', 'The first bid locks the row, so the second one must wait and read the new price.')}
  </section>`;

  const $ = s => root.querySelector(s);
  const paneOf = mode => $(`[data-mode=${mode}]`);
  const block = (kind, cols, text) => `<i class="${kind}" style="grid-column:${cols}">${text}</i>`;
  const secs = ms => (ms / 1000).toFixed(2);
  // keep every timeline, so we can stop all of them on leave
  function timeline(options) { const t = gsap.timeline(options); live.push(t); return t; }
  function stopAll() { live.forEach(t => t.kill()); live = []; gsap.set(root.querySelectorAll('.swing,.no,.pane'), { clearProps: 'all' }); }

  function clear(mode, note = 'Not run yet. Two real database sessions will bid here.', bad) {
    const p = paneOf(mode), why = p.querySelector('.why');
    p.dataset.state = 'empty';
    p.querySelectorAll('.tr').forEach(t => t.innerHTML = '');
    p.querySelector('.end').innerHTML = `<p class="note${bad ? ' bad' : ''}" role="status">${esc(note)}</p>`;
    why.textContent = why.dataset.first; p.querySelector('.time').textContent = '';
  }

  function buttons() {
    root.querySelectorAll('.go,.only').forEach(b => b.disabled = busy);
    $('.go').textContent = busy ? 'Battle is running' : played ? 'Replay the battle' : 'Start the battle';
    $('.go').classList.toggle('first', !played && !busy);
  }

  // ---- 1. While SQL Server works: the lanes fill in real time ----
  function showLive(mode) {
    const p = paneOf(mode), safe = mode === 'safe', plan = PLAN[mode], old = n(start);
    clear(mode); p.dataset.state = 'live';
    const [ali, sara] = p.querySelectorAll('.tr');
    ali.innerHTML = block('r', '1/5', (safe ? 'Locks, reads ' : 'Reads ') + old) + block('g soon', '5/9', 'Saving ' + n(BID.Ali));
    sara.innerHTML = safe ? block('w', '1/9', 'Waits for the lock') : block('r', '1/5', 'Reads ' + old) + block('x soon', '9/13', 'Saving ' + n(BID.Sara));
    p.querySelector('.end').innerHTML = '<div><span class="k">Seconds</span><div class="num big sec">0.0</div></div><p class="say" role="status"></p>';
    const sec = p.querySelector('.sec'), say = p.querySelector('.say'), head = p.querySelector('.head');
    const tell = (text, at) => t.call(() => { say.textContent = text; }, null, at);
    const fill = (el, at, time, to = 0) => el && t.fromTo(el, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: `inset(0 ${to}% 0 0)`, duration: time, ease: 'none' }, at);
    const t = timeline(), began = performance.now();
    const [a1, a2] = ali.children, [s1, s2] = sara.children;
    fill(a1, 0, plan.first); fill(a2, plan.first, .3);
    if (safe) { fill(s1, .4, plan.first - .4, 50); }
    else { fill(s1, .4, plan.first - .4); fill(s2, plan.second, .3); }
    // the head is the clock hand: one third of the lane = the first bid is saved
    t.fromTo(head, { xPercent: 0 }, { xPercent: 33.333, duration: plan.first, ease: 'none' }, 0);
    if (!safe) t.to(head, { xPercent: 66.667, duration: plan.second - plan.first, ease: 'none' }, plan.first);
    tell(safe ? 'Ali locks the auction row and reads the price.' : 'Ali reads the price.', 0);
    tell(safe ? 'Sara wants the same row, but it is locked.' : 'Sara reads the same old price.', .4);
    tell(safe ? 'Ali saves. The lock opens for Sara.' : 'Ali saves. Sara still trusts the old price.', plan.first);
    if (!safe) tell('Sara saves too.', plan.second);
    tell('Waiting for the answer of the server.', plan.second + .9);
    const tick = () => { sec.textContent = ((performance.now() - began) / 1000).toFixed(1); };
    t.to({}, { duration: 40, onUpdate: tick }, 0);
  }

  // ---- 2. Read the real answer. Nothing here is a script ----
  function explain(r) {
    const bids = [{ who: 'Ali', ...r.ali }, { who: 'Sara', ...r.sara }].sort((a, b) => a.end_ms - b.end_ms);
    const [one, two] = bids, refused = bids.filter(b => !b.accepted), top = r.real_highest_user;
    const waited = r.mode === 'safe' && two.start_ms < one.end_ms;
    let note, stamp, why;
    if (r.lost_update) {
      note = `${r.auction_says_user} overwrote ${top}.`; stamp = 'Lost update';
      why = `Both read the old price, so the last save replaced the higher bid.`;
    } else {
      stamp = top ? r.auction_says_user + ' leads' : 'No winner';
      note = refused.length ? `${refused[0].who}: “${refused[0].message}”` : 'Both bids were saved.';
      why = refused.length === 1 && waited && refused[0] === two ? `${two.who} waited, then read the new price, so the lower bid was refused.`
        : refused.length === 2 ? 'The database refused both bids, so nothing was saved.'
        : refused.length ? 'The database refused one bid, so no update was lost.' : 'The bids were saved in the right order, so no update was lost this time.';
    }
    return { bids, one, two, waited, refused, note, stamp, why };
  }

  function showResult(r) {
    const p = paneOf(r.mode), safe = r.mode === 'safe', x = explain(r), old = n(start);
    p.dataset.state = 'done';
    x.bids.forEach((b, i) => {
      const waits = i === 1 && x.waited, late = i === 1 && r.lost_update;
      const word = !b.accepted ? 'Rejected ' : safe ? 'Accepted ' : 'Saves ';
      p.querySelector(`[data-who=${b.who}]`).innerHTML =
        (waits ? block('w', '1/9', 'Waits for the lock') : block('r', '1/5', (safe ? 'Locks, reads ' : 'Reads ') + old)) +
        block(b.accepted && !late ? 'g' : 'x', i ? '9/13' : '5/9', word + n(BID[b.who]));
    });
    p.querySelector('.end').innerHTML = `
      <div class="says"><span class="k">Auction says</span><div class="num big"><span class="now">${n(r.auction_says)}</span></div></div>
      <div class="real"><span class="k">Real highest</span><div class="num">${n(r.real_highest)}</div></div>
      <div class="v"><p>${esc(x.note)}</p><strong>${esc(x.stamp)}</strong></div>`;
    p.querySelector('.why').textContent = x.why;
    p.querySelector('.time').textContent = ['ali', 'sara'].map(k => `${k === 'ali' ? 'Ali' : 'Sara'} ${secs(r[k].start_ms)} to ${secs(r[k].end_ms)} s`).join(', ');
    return play(p, r, x);
  }

  // ---- 3. Show what the database did ----
  const swing = who => $(who === 'Ali' ? '.paddle.a .swing' : '.paddle.s .swing');
  function play(p, r, x) {
    const q = s => p.querySelector(s), t = timeline(), last = p.querySelector(`[data-who=${x.two.who}] i:last-child`);
    const now = q('.now'), way = who => who === 'Ali' ? 1 : -1;      // direction to the box
    t.fromTo(q(`[data-who=${x.one.who}] i:last-child`), { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: .3, ease: 'power3.out' }, 0);
    if (x.waited) t.fromTo(q('.w'), { clipPath: 'inset(0 50% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: .3 }, 0);
    t.fromTo(last, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: .3, ease: 'power3.out' }, r.lost_update ? .75 : .35);
    t.from(q('.says .k'), { opacity: 0, duration: .3 }, 0);
    let end = .8;
    if (r.lost_update) {
      // the first price is really there, then the second save pushes it out
      const gone = document.createElement('span');
      gone.className = 'gone'; gone.setAttribute('aria-hidden', 'true'); gone.textContent = n(BID[x.one.who]);
      now.after(gone);
      const hit = swing(x.two.who), hurt = swing(x.one.who), side = way(x.two.who);
      t.from(gone, { yPercent: 110, duration: .4, ease: 'power3.out' }, 0)
        .to(hit, { x: side * 46, rotation: side * 9, duration: .22, ease: 'power3.in' }, .6)
        .to(hurt, { x: side * 60, rotation: side * 17, duration: .3, ease: 'power3.out' }, .8)
        .to(gone, { yPercent: 125, rotation: 7, duration: .42, ease: 'power2.in' }, .85)
        .from(now, { yPercent: -125, duration: .42, ease: 'power3.in' }, .85)
        .fromTo(p, { x: 0 }, { keyframes: { x: [0, -7, 6, -3, 0] }, duration: .35 }, 1.27)
        .to([hit, hurt], { x: 0, rotation: 0, duration: .9, ease: 'elastic.out(1,.6)' }, 1.3)
        .call(() => gone.remove(), null, 1.4);
      end = 1.45;
    } else {
      t.from(now, { yPercent: 110, duration: .5, ease: 'power3.out' }, .1);
      x.refused.forEach(b => {
        const s = swing(b.who), no = s.querySelector('.no');
        t.to(s, { keyframes: { x: [0, -14, 13, -9, 6, 0] }, duration: .45 }, .4)
          .fromTo(no, { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: .22, ease: 'power3.in' }, .5)
          .to(s, { yPercent: 62, rotation: way(b.who) * -16, duration: .5, ease: 'power2.in' }, 1.15)
          .set(no, { opacity: 0 }, 2.5)
          .to(s, { yPercent: 0, rotation: 0, duration: .8, ease: 'power3.out' }, 2.5);
      });
      const lead = x.bids.find(b => b.who === r.auction_says_user && b.accepted);
      if (lead) t.to(swing(lead.who), { y: -16, scale: 1.05, duration: .4, ease: 'back.out(2)' }, .9)
        .to(swing(lead.who), { y: 0, scale: 1, duration: .6, ease: 'power2.inOut' }, 2.5);
    }
    t.from(q('.real'), { opacity: 0, y: 16, duration: .4 }, end - .2)
      .from(q('.v p'), { opacity: 0, y: 10, duration: .3 }, end + .1)
      .fromTo(q('.v strong'), { opacity: 0, scale: 2.1 }, { opacity: 1, scale: 1, duration: .28, ease: 'power4.in' }, end + .25)
      .fromTo(q('.end'), { y: 0 }, { keyframes: { y: [0, 5, -2, 0] }, duration: .22 }, end + .53)
      .from(q('.why'), { opacity: 0, duration: .4 }, end + .5).addLabel('told', end + .8);
    if (calm) t.progress(1);
    // the next battle may start when the text is there, a replay when everything is at rest
    return calm ? { told: 0, rest: 0 } : { told: t.labels.told * 1000, rest: t.duration() * 1000 };
  }

  // ---- Run one or both modes ----
  let pending = null;
  async function run(modes) {
    if (busy) return;
    const mine = visit;
    busy = true; stopAll(); buttons();
    modes.forEach(m => clear(m, m === modes[0] ? undefined : 'Next: the same two bids again.'));
    await pending;                             // a battle of the last visit may still run in SQL Server
    if (mine !== visit) return;
    for (const mode of modes) {
      if (innerWidth <= 1100) paneOf(mode).scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
      showLive(mode);
      const clock = live[live.length - 1];
      try {
        const call = BW.api('/api/battle', { mode }, NAME[mode] + ' battle: two sessions');
        pending = call.catch(() => {});
        const r = await call;
        if (mine !== visit) return;            // the user left the page
        clock.kill();
        const time = showResult(r);
        played = true;
        await wait(mode === modes[modes.length - 1] ? time.rest : time.told + 700);
      } catch (e) {
        if (mine !== visit) return;
        clock.kill(); clear(mode, 'The battle did not run. ' + e.message, true);
        modes.filter(m => m !== mode && paneOf(m).dataset.state === 'empty').forEach(m => clear(m));
        break;
      }
      if (mine !== visit) return;
    }
    busy = false; buttons();
  }

  // empty panes and stop everything
  function restart() { visit++; busy = false; played = false; stopAll(); clear('unsafe'); clear('safe'); buttons(); }

  async function loadBox() {
    const mine = visit;
    try {
      const { auction } = await BW.api('/api/auctions/10');
      if (mine !== visit) return;
      start = auction.StartPrice;
      $('.intro').textContent = `The box starts at Rs ${n(start)}. Same two bids, with and without a lock.`;
      $('.tagl').textContent = `Lot ${auction.AuctionID}, ${auction.ItemName}`;
    } catch (e) { if (mine === visit) $('.intro').textContent = e.message; }
  }

  BW.page('battle', {
    title: 'Bid Battle', html,
    init(el) {
      root = el;
      $('.go').onclick = () => run(['unsafe', 'safe']);
      root.querySelectorAll('.only').forEach(b => b.onclick = () => run([b.closest('.pane').dataset.mode]));
      addEventListener('bw-reset', () => { if (BW.current === 'battle') { restart(); loadBox(); } });
    },
    enter() { restart(); return loadBox(); },
    leave() { visit++; busy = false; stopAll(); }
  });
})();
