/* The record of finished runs, kept in this browser: the score board on the title screen and the score
 * on the ending. A run is written when it ends; an abandoned one is not. */
(function () {
  'use strict';
  const KEY = 'sotto-runs', KEEP = 50;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const GOALS = ['Water renews', 'Food date', 'One people', 'New skill holder'];
  const WON = ['held', 'thin', 'divided'];
  let memory = [];                       // used where the browser will not store anything

  function list() {
    try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(r => r && Data.TEXT.endings[r.over]) : []; } catch (e) { return memory; }
  }
  /* a point a day lived, a hundred for each goal met, two hundred more for reaching the end of the year */
  const score = r => Math.min(r.day, Data.V.days) + 100 * r.goals.filter(Boolean).length + (WON.includes(r.over) ? 200 : 0);
  const ranked = () => list().slice().sort((a, b) => score(b) - score(a) || b.at - a.at);

  /* write a finished run down; says what it scored and how it stands */
  function add(run) {
    const before = list(), best = before.reduce((m, r) => Math.max(m, score(r)), -1);
    const r = Object.assign({ at: Date.now() }, run);
    // the newest fifty, but the best one is never dropped
    let all = before.concat(r);
    if (all.length > KEEP) { const top = all.slice().sort((a, b) => score(b) - score(a))[0]; all = all.slice(-KEEP); if (!all.includes(top)) all[0] = top; }
    memory = all;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* not stored: kept until the page closes */ }
    const mine = score(r);
    return { score: mine, best: Math.max(best, mine), first: best < 0, record: mine > best };
  }

  /* the board itself, for a panel */
  function board() {
    const box = el('div', 'runs'), all = ranked();
    if (!all.length) { box.append(el('p', 'none', 'No finished runs yet. A run is written here when it ends.')); return box; }
    const newest = Math.max(...all.map(r => r.at));
    const table = el('table'), head = el('tr');
    for (const h of ['', 'How it ended', 'Day', 'Goals met', 'Score']) head.append(el('th', '', h));
    table.append(head);
    all.slice(0, 12).forEach((r, i) => {
      const tr = el('tr', r.at === newest ? 'newest' : ''), how = el('td', 'how'), goals = el('td', 'marks');
      how.append(el('b', '', Data.TEXT.endings[r.over][0]));
      const when = new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
      how.append(el('small', '', [when, r.rock && 'rock ' + r.rock, r.series && 'TV timings'].filter(Boolean).join(', ')));
      r.goals.forEach((ok, k) => { const m = el('i', ok ? 'on' : ''); m.title = GOALS[k] + (ok ? ': met' : ': missed'); goals.append(m); });
      tr.append(el('td', 'rank', i + 1), how, el('td', 'num', Math.min(r.day, Data.V.days)), goals, el('td', 'num score', score(r)));
      table.append(tr);
    });
    box.append(table, el('p', 'how-scored', 'One point for each day, 100 for each goal met, and 200 for getting through the year.'));
    return box;
  }

  window.Runs = { add, list, board, score };
})();
