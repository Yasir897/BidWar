// security.js : test what each database role may do (GRANT and DENY)
(() => {
  const { n, esc, calm, wait } = BW;
  const ROLES = { bidder: 'BidderUser', auditor: 'AuditorUser' };
  const ACTIONS = {                            // name on the page, object in the database
    view_live: ['See live auctions', 'SELECT vw_LiveAuctions'],
    place_bid: ['Place a bid', 'EXECUTE usp_PlaceBid'],
    read_users: ['Read users', 'SELECT Users'],
    read_log: ['Read the audit log', 'SELECT BidLog'],
    delete_bids: ['Delete all bids', 'DELETE Bids']
  };
  let root, role = 'bidder', busy = false, visit = 0;
  const $ = s => root.querySelector(s);

  const html = `
  <section class="hall">
    <div class="roles" role="group" aria-label="Choose the database user">
      ${Object.keys(ROLES).map(r => `<button type="button" class="role" data-role="${r}"><span class="big">${r}</span></button>`).join('')}
    </div>
    <div class="gate" data-state="idle">
      <div class="lamp"><i class="arm"></i><i class="bar"></i></div>
      <div class="frame"><div class="room">
        <div class="inside"><h2 class="yes">Allowed</h2><p class="ok"></p><div class="rows"></div></div>
        <div class="leaf l"><i></i></div><div class="leaf r"><i></i></div>
        <p class="plate"></p>
        <div class="beam"><strong>Denied</strong></div>
        <p class="refuse"></p>
      </div></div>
    </div>
  </section>
  <section class="strip"><h1>Who can do what?</h1><p>Every test runs in SQL Server as this user. All test changes are rolled back.</p><button class="again all" type="button">Test all</button></section>
  <section class="boardbox"><table class="board">
    <caption>Click an action to test it</caption>
    <thead><tr><td></td>${Object.entries(ACTIONS).map(([a, t]) => `<th scope="col"><button type="button" class="act" data-act="${a}"><b>${t[0]}</b><small>${t[1]}</small></button></th>`).join('')}</tr></thead>
    <tbody>${Object.keys(ROLES).map(r => `<tr data-row="${r}"><th scope="row">${r}</th>${Object.keys(ACTIONS).map(a => `<td data-cell="${r}-${a}"></td>`).join('')}</tr>`).join('')}</tbody>
  </table><p class="rule">A role can do only what we GRANT. DENY is stronger: it blocks the action even if another GRANT allows it.</p></section>`;

  const cell = (r, a) => $(`[data-cell=${r}-${a}]`);
  function emptyCell(td) { td.className = ''; td.innerHTML = '<span class="none">Not tested</span>'; }

  function gate(state, text) {
    $('.gate').dataset.state = state;
    if (text !== undefined) $('.plate').textContent = text;
  }

  function choose(r) {
    role = r;
    root.querySelectorAll('.role').forEach(b => b.setAttribute('aria-pressed', b.dataset.role === r));
    root.querySelectorAll('[data-row]').forEach(tr => tr.classList.toggle('mine', tr.dataset.row === r));
    $('.all').textContent = 'Test all as ' + r;
    mark(null);
    gate('idle', ROLES[r] + ' is at the gate. Choose an action below.');
  }
  function mark(a) { root.querySelectorAll('.act').forEach(b => b.classList.toggle('now', b.dataset.act === a)); }
  function lock(on) { busy = on; root.querySelectorAll('.role,.act,.all').forEach(b => b.disabled = on); }

  // returned rows, exactly the columns that SQL Server sent
  function table(rows) {
    if (!rows.length) return '';
    const cols = Object.keys(rows[0]), num = c => typeof rows[0][c] === 'number', money = /Bid$|Amount|Balance/;
    return `<table><thead><tr>${cols.map(c => `<th scope="col"${num(c) ? ' class="nr"' : ''}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r =>
      `<tr>${cols.map(c => `<td${num(c) ? ' class="nr"' : ''}>${r[c] === null ? 'NULL' : money.test(c) ? n(r[c]) : esc(r[c])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  // Ask SQL Server once and move the gate. Returns false when we must stop.
  async function test(action, mine) {
    mark(action);
    gate('ask', `${ROLES[role]} asks: ${ACTIONS[action][0].toLowerCase()}`);
    const td = cell(role, action); emptyCell(td);
    try {
      const [r] = await Promise.all([
        BW.api('/api/security', { role, action }, `${ROLES[role]}: ${ACTIONS[action][0].toLowerCase()}`),
        wait(calm ? 0 : 420)]);                // time for the gate to close first
      if (mine !== visit) return false;
      if (r.allowed) {
        $('.ok').textContent = r.message === 'Allowed.' ? `${r.rows.length} rows came back.` : r.message + ' Then the test was rolled back.';
        $('.rows').innerHTML = table(r.rows);
      } else $('.refuse').textContent = r.message;
      gate(r.allowed ? 'open' : 'denied');
      td.className = r.allowed ? 'yes' : 'no';
      td.innerHTML = `<span class="stampit">${r.allowed ? 'Allowed' : 'Denied'}</span>`;
      return true;
    } catch (e) {
      if (mine !== visit) return false;
      gate('error', 'The test did not run. ' + e.message);
      td.textContent = 'Not run';
      return true;                             // the other actions can still be tested
    }
  }

  async function run(actions) {
    if (busy) return;
    const mine = visit;
    lock(true);
    if (actions.length > 1) actions.forEach(a => emptyCell(cell(role, a)));
    for (const a of actions) {
      if (!await test(a, mine)) break;
      if (a !== actions[actions.length - 1]) await wait(calm ? 300 : 1100);
      if (mine !== visit) return;
    }
    if (mine === visit) lock(false);
  }

  function clearBoard() { visit++; lock(false); root.querySelectorAll('[data-cell]').forEach(emptyCell); choose(role); }

  BW.page('security', {
    title: 'Security', html,
    init(el) {
      root = el;
      root.querySelectorAll('.role').forEach(b => b.onclick = () => choose(b.dataset.role));
      root.querySelectorAll('.act').forEach(b => b.onclick = () => run([b.dataset.act]));
      $('.all').onclick = () => run(Object.keys(ACTIONS));
      $('.plate').setAttribute('role', 'status'); $('.refuse').setAttribute('role', 'status'); $('.ok').setAttribute('role', 'status');
      root.querySelectorAll('[data-cell]').forEach(emptyCell);
      addEventListener('bw-reset', () => { if (BW.current === 'security') clearBoard(); });
    },
    enter() { visit++; lock(false); choose(role); },
    leave() { visit++; lock(false); }
  });
})();
