/* "To do": everything that needs the keyholder right now, each with buttons that deal with it, and below it
 * the latest messages. The list is worked out from the state of the refuge each time, so an item goes away
 * by itself once it has been dealt with. It offers actions; it does nothing until one is pressed. */
(function () {
  'use strict';
  const V = Data.V, T = Data.TEXT;
  const $ = id => document.getElementById(id);
  let host = null, open = false, drawn = '', held = false, known = null;   // known: the kinds of item shown since the list was opened
  const kind = i => i.title.replace(/\d+/g, '#');                           // "Water for 12 days" tomorrow is the same item

  const room = id => Art.byId[id].name;
  /* the work a button would take someone away from: said on the button, so the cost of pressing it is seen */
  const FROM = { plant: 'the plant', coolers: 'the coolers', inspect: 'the restart', grid: 'the grid', bay: 'the bay', teach: 'teaching' };
  /* the technician of a trade best placed to take on a job */
  function free(s, skill, job) {
    const rank = t => (t.job === 'rest' ? 3 : t.job === 'maintain' ? 2 : 1) - t.fatigue / 200;
    return s.techs.filter(t => t.skill === skill && !t.out && !t.resting && t.job !== job).sort((a, b) => rank(b) - rank(a))[0];
  }

  function issues(s) {
    const out = [], on = job => s.techs.filter(t => t.job === job && !t.out).length;
    const one = x => x.replace(/\b1 (more )?days\b/g, '1 $1day');
    const add = (level, title, text, acts) => out.push({ level, title: one(title), text: one(text), acts: acts.filter(Boolean) });
    const sendTo = (skill, job, where) => { const t = free(s, skill, job); return t && [`Send ${t.name}`, () => host.send(t.id, where)]; };
    const more = (key, n, label) => (Sim.availableHands(s) > Sim.handsUsed(s) && s.hands[key] < V.handCaps[key]) && [label, () => host.hand(key, n)];
    const show = id => ['Show room', () => host.show(id)];
    const council = ['Open council', () => host.council()];

    for (const f of s.faults) {
      // who is already on it: the same pick the simulation makes for someone on maintenance (People.faultFor mirrors sim.js work())
      const onIt = s.techs.filter(x => x.job === 'maintain' && !x.out && !x.resting && People.faultFor(s, x) === f);
      // to send: someone of the trade not already there; if none is fit, anyone fit (slower, but better than nobody)
      const fit = s.techs.filter(x => !x.out && !x.resting && !onIt.includes(x)), byRounds = (a, b) => (a.job === 'maintain' ? 0 : 1) - (b.job === 'maintain' ? 0 : 1) || a.fatigue - b.fatigue;
      // once one of the trade is on it, no more are offered: pressing the button again and again pulled every fitter off the water plant
      const trade = onIt.some(x => x.skill === V.faultSkill[f.kind]);
      const where = Art.FAULT_ROOM[f.kind], t = trade ? null : fit.filter(x => x.skill === V.faultSkill[f.kind]).sort(byRounds)[0] || (onIt.length ? null : fit.sort(byRounds)[0]);
      add(f.kind === 'pump' ? 2 : 1, `Broken: ${T.faults[f.kind]}`, `In ${room(where)}. About ${Math.ceil(f.left)} days of work for one of the trade.` +
        (onIt.length ? ` ${onIt.map(x => x.name).join(', ')} ${onIt.length > 1 ? 'are' : 'is'} on it.` : ' Nobody is working on it.'),
        [t && [`Send ${t.name}${FROM[t.job] ? ' from ' + FROM[t.job] : ''}`, () => host.send(t.id, where)], show(where)]);
    }
    const f = Sim.forecast(s), days = Math.floor(f.waterDays);
    if (s.plant.stage !== 'done') {
      const dry = s.cistern <= 0 && [2, 'The cistern is empty', `${Math.max(0, V.dryDaysLimit - s.dryDays)} more dry days and the refuge is lost. Only the repaired plant brings water back.`];
      const left = days < 1 ? 'less than a day' : `${days} days`;
      let spare = null;
      if (!on('plant')) add(2, 'Nobody is on the water plant', dry ? dry[2] : `The cistern has about ${left} left.`, [sendTo('water', 'plant', 'pump'), show('pump')]);
      else if (dry) add(dry[0], dry[1], dry[2], [sendTo('water', 'plant', 'pump'), more('shop', 2, '+2 at the bench'), show('pump')]);
      // a fitter back from a repair stays on rounds: say so, or a player led by this list kept one fitter on the wheel all year
      else if (on('plant') < 3 && (spare = s.techs.find(t => t.skill === 'water' && !t.out && !t.resting && (t.job === 'rest' || (t.job === 'maintain' && !People.faultFor(s, t))))))
        add(days < 45 ? 2 : 1, `Only ${on('plant')} fitter${on('plant') > 1 ? 's' : ''} on the water plant`, `Three work it properly. ${spare.name} is free. The cistern has about ${left} left.`,
          [[`Send ${spare.name}`, () => host.send(spare.id, 'pump')], council]);
      // what is still left to try, in so many words: "ration it" alone sent a player to a table of ten levers
      else if (days < 60 || (f.waterRisk && s.day >= 3)) {
        const todo = [s.policy.water < 2 && (s.policy.water ? 'cut water further' : 'ration water'), s.policy.workshop < 2 && 'give the bench priority power'].filter(Boolean);
        // say the two dates side by side: without them nobody could tell a slow repair from a safe one
        const race = f.waterRisk ? `At this pace the wheel is fitted about day ${Math.round(f.plantEta)}, later if it fails its test; the cistern is dry about day ${Math.round(f.dryDay)}. ` : '';
        add(days < 25 || (f.waterRisk && todo.length) ? 2 : 1, f.waterRisk ? 'The wheel may be too late' : `Water for ${left}`, race + (todo.length ? `In the council: ${todo.join(', and ')}. ` : '') + (s.hands.shop < V.handCaps.shop ? 'More hands at the bench hurry the wheel.' : 'The bench is fully crewed.'),
          [todo.length && council, sendTo('water', 'plant', 'pump'), more('shop', 2, '+2 at the bench')]);
      }
      else if (s.plant.stage !== 'unknown' && s.hands.shop < 4) add(1, 'The bench is short of help', 'More hands make the pump wheel sooner.', [more('shop', 2, '+2 at the bench'), show('bench')]);
    }
    if (!s.restarted && s.scenario !== 'series' && !on('inspect')) add(1, 'The reactors are down', 'Electricians bring the restart closer.', [sendTo('power', 'inspect', 'reactor'), show('reactor')]);
    if (!s.sinkBack && (on('coolers') < 2 || s.hands.winch < 4)) {
      const ice = Math.floor(f.iceDays), urgent = s.restarted && !s.tripped && ice < 15;
      add(urgent || s.tripped || s.heat > 0 ? 2 : 1, 'The coolers are still stowed', s.tripped ? 'The ice is spent and the units have tripped. They cannot run again until the coolers are out.' :
        s.restarted ? `The ice lasts about ${ice} more days.` : 'Once the reactors run, the ice melts fast.',
        [on('coolers') < 3 && sendTo('air', 'coolers', 'winch'), more('winch', 2, '+2 on the winch'), show('winch')]);
    }
    // once the coolers are out the winch has nothing left to do: its crew is better in the grow bay
    if (s.sinkBack && (s.hands.farm < 4 || (s.hands.winch > 0 && s.hands.farm < V.handCaps.farm))) {
      const room_ = V.handCaps.farm - s.hands.farm;
      const move = s.hands.winch > 0 && room_ > 0 && ['Move winch people here', () => { const n = s.hands.winch; host.hand('winch', -n); host.hand('farm', Math.min(n, V.handCaps.farm - s.hands.farm)); }];
      if (s.hands.farm < 4) add(1, 'The grow bay is short-handed', 'It can be lit now. The food date depends on it.', [move, more('farm', 2, '+2 in the grow bay'), show('grow')]);
      else add(1, 'The winch crew has nothing to do', `The coolers are out. ${s.hands.winch} still stand at the winch; the grow bay has room.`, [move, show('grow')]);
    }
    // the repaired bay counts all year towards the food date, and the lesson's plan was followed without it
    if (s.sinkBack && s.bay < 1 && !on('bay')) add(1, 'The grow bay needs repair', 'Repaired, it grows more all year, and the food date depends on it. An air technician is quickest.', [sendTo('air', 'bay', 'grow'), show('grow')]);
    // what is wearing support down today, by the rules of sim.js people(): the player could not see it anywhere
    const p = s.policy, drains = [p.water > 0 && 'water rations', p.food > 0 && 'food rations', p.quarters === 0 && 'dimmed quarters', p.shift === 'long' && 'long shifts',
      p.rota === 'idle' && s.hands.winch + s.hands.farm + s.hands.shop > 8 && 'heavy work left to the idle', !s.roll && s.day > 15 && 'eight left off the roll',
      p.delegate && 'CUSTODE isolating faults', s.plant.stage !== 'done' && s.cistern < V.cisternL / 3 && 'a low cistern'].filter(Boolean);
    if (s.support < V.removalSupport + 12 || s.trust.vetted < 20) add(s.lowDays ? 2 : 1, 'People are turning against you', (s.lowDays ? `The key goes in ${Math.max(0, V.removalDays - s.lowDays)} days unless support recovers.` : `Support is ${Math.round(s.support)}. Under ${V.removalSupport} is dangerous.`) +
      (drains.length ? ` Wearing it down: ${drains.join(', ')}.` : ''),
      [more('care', 2, '+2 in the care corner'), council]);
    // by how long the stock lasts at today's use (as the Air ring shows it), not by the stock alone
    if ((f.airDays < 30 || s.co2 > 1.5) && !s.faults.some(x => x.kind === 'air')) add(s.co2 > 1.5 || f.airDays < 10 ? 2 : 1, 'Air stock is low',
      (s.kw <= 0 && s.day > 0 ? 'Nothing is treating the air: there is no power.' : `The chemicals last about ${Math.floor(f.airDays)} days at today's use.`) + (s.restarted && !s.tripped ? ' A lit grow bay helps.' : ' Get the units running.'), [show('air'), s.sinkBack && more('farm', 2, '+2 in the grow bay')]);
    // a cut that has done its work still costs trust every day: nothing said so, and runs that held the water ended divided
    const eased = [s.plant.stage === 'done' && s.kw > 0 && s.policy.water > 0 && 'the plant refills the cistern: water can go back to normal',
      s.sinkBack && s.policy.quarters === 0 && 'the coolers are out: the quarters can have their light back'].filter(Boolean);
    if (eased.length && !(s.voteWait > 0 && s.powers <= 0)) add(1, 'A cut is no longer needed', eased.join('; ').replace(/^./, c => c.toUpperCase()) + '. Every day under a cut costs trust.', [council]);
    if (s.plant.stage === 'done' && !s.newHolders.length && !on('teach')) {
      const t = s.techs.filter(x => !x.out && !x.resting).sort((a, b) => (a.trait === 'teacher' ? -1 : 0) - (b.trait === 'teacher' ? -1 : 0) || (a.job === 'rest' ? -1 : 0))[0];
      add(1, 'Nobody is teaching', 'One apprentice meets a goal for the year.', [t && [`${t.name}: teach`, () => host.send(t.id, 'school')]]);
    }
    // told to rest and still tired is not idle
    const idle = s.techs.filter(t => t.job === 'rest' && !t.out && !t.resting && !(host.rested && host.rested(t.id) && t.fatigue > 30));
    if (idle.length) add(1, `${idle.length} technician${idle.length > 1 ? 's have' : ' has'} nothing to do`, idle.map(t => t.name).join(', ') + '.',
      [['Put on rounds', () => host.rounds(idle.map(t => t.id))], [`Pick ${idle[0].name}`, () => host.select(idle[0].id)]]);
    // an event has taken hands away: the crews shown in the rooms are not all working
    const away = V.hands - Sim.availableHands(s), posted = Sim.handsUsed(s), can = Sim.availableHands(s);
    if (away > 0 && posted > can) add(1, `${away} people are away from the crews`,
      `Only ${can} of the ${posted} you posted can work, every crew thinned alike, for ${Math.max(...s.handsOut.map(h => h.days))} more days. Take people off the crews that matter least.`, []);
    return out.sort((a, b) => b.level - a.level);
  }

  function update() {
    const s = host && host.state(), btn = $('todobtn'), box = $('inbox');
    if (!btn) return;
    if (!s || host.screen() !== 'game' || s.over) { btn.hidden = true; if (open) set(false); return; }
    const list = issues(s), worst = list.reduce((a, i) => Math.max(a, i.level), 0);
    btn.hidden = false;
    btn.className = worst === 2 ? 'bad' : worst === 1 ? 'warn' : 'calm';
    // the button keeps its name when nothing is waiting: the lesson and the help send people to "To do"
    const label = `To do <b>${list.length}</b>`;
    if (btn.innerHTML !== label) btn.innerHTML = label;
    if (!open) return;
    const said = host.heard().slice(-8).reverse();
    const key = JSON.stringify([list.map(i => [i.title, i.text, i.level, i.acts.map(a => a[0])]), said.length && said[0]]);
    if (key === drawn || held) return;            // unchanged, or a button is being pressed: leave the buttons where the pointer is
    drawn = key;
    const body = box.querySelector('.items'), at = [body.scrollTop, body.scrollLeft];
    let fresh = null;                                   // the first item that was not there before
    body.textContent = '';
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    if (!list.length) body.append(el('p', 'none', 'Nothing needs you just now. Let time run.'));
    for (const i of list) {
      const card = el('section', i.level === 2 ? 'bad' : ''), row = el('div', 'acts');
      card.append(el('h4', '', i.title), el('p', '', i.text));
      for (const [name, run] of i.acts) { const b = el('button', '', name); b.onclick = () => { run(); drawn = ''; update(); }; row.append(b); }
      card.append(row); body.append(card);
      if (known && !fresh && !known.has(kind(i))) fresh = card;
    }
    if (said.length) {
      body.append(el('h5', '', 'Latest messages'));
      for (const m of said) { const p = el('p', 'said'); p.append(el('b', '', 'Day ' + m.day), document.createTextNode(' ' + m.line)); body.append(p); }
    }
    // just opened: start at the top. Something new since: bring it into view. Otherwise stay where the reader was
    if (!known) body.scrollTop = body.scrollLeft = 0;
    else if (fresh) { body.scrollTop = body.scrollLeft = 0; const a = fresh.getBoundingClientRect(), b = body.getBoundingClientRect(); body.scrollTop = a.top - b.top - 10; body.scrollLeft = a.left - b.left - 10; fresh.classList.add('new'); }
    else { body.scrollTop = at[0]; body.scrollLeft = at[1]; }
    known = new Set(list.map(kind));
  }

  function set(on) {
    if (open === on) return;
    open = on; drawn = ''; known = null;
    const box = $('inbox');
    box.hidden = !on;
    document.body.classList.toggle('todo', on);
    if (on) { const r = $('stage').getBoundingClientRect(); box.style.top = (r.top + 4) + 'px'; box.style.maxHeight = (r.height - 8) + 'px'; }
    host.layout(on);
    update();
  }

  window.Notices = {
    init(h) {
      host = h;
      $('todobtn').onclick = () => { host.sound('click'); set(!open); if (open) host.opened(); };
      $('inbox').querySelector('header button').onclick = () => { host.sound('click'); set(false); };
      window.addEventListener('resize', () => { if (open) { open = false; set(true); } });
      // the list is redrawn as days pass: not while a button in it is held, or the press would be lost
      $('inbox').addEventListener('pointerdown', () => { held = true; });
      for (const up of ['pointerup', 'pointercancel']) window.addEventListener(up, () => { held = false; });
    },
    update, issues: s => issues(s),
    show: on => { set(on); },
    get open() { return open; }
  };
})();
