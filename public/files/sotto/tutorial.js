/* The guided first days. Each step explains one thing, lights up what it is talking about, and where there
 * is something to do it waits until it is done. It only watches the game; it changes nothing by itself,
 * except when the player presses a button that says so. Figures are read from data.js. */
(function () {
  'use strict';
  const V = Data.V;
  const $ = id => document.getElementById(id);
  const n = x => x.toLocaleString('en-GB');

  const techs = c => c.s.techs;
  const on = (c, job, ids) => ids.filter(id => techs(c).find(t => t.id === id).job === job).length;
  const k = key => `<kbd>${key}</kbd>`;
  const idle = (c, ids, jobs) => ids.filter(id => jobs.includes(techs(c).find(t => t.id === id).job));
  /* "Cap and Greybeard have no orders yet." for whoever of them is still without one */
  const unordered = (c, ids, useful) => {
    const names = ids.map(id => `<b>${techs(c).find(t => t.id === id).name}</b>`);
    if (!names.length) return 'Everyone else already has orders.';
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
    return `${list} ${names.length > 1 ? 'have' : 'has'} no ${useful ? 'useful ' : ''}orders yet.`;
  };

  /* ch: chapter. text: paragraphs. task + done: something to do. pulse: a room and technician marked in the refuge.
     glow: parts of the screen to light up. */
  const STEPS = [
    // ---------------------------------------------------------------- the situation
    { id: 'welcome', ch: 'The situation', title: 'You hold the key', text: [
      `A comet has struck. The doors of <b>Sotto</b>, a refuge in an old Sardinian mine, were shut three days ago with <b>${V.people} people</b> inside. It was built to house ${V.built}.`,
      `Your job is to get everyone through <b>one year</b>. You do not turn valves yourself: you <b>decide who does what</b>, and you chair the council.`,
      `Time is stopped while you learn. Take as long as you like.`] },
    { id: 'losing', ch: 'The situation', title: 'How a run can end', text: [
      `The year ends early if any one of these happens:`,
      `<ul><li><b>Water:</b> the cistern stays dry for ${V.dryDaysLimit} days.</li><li><b>Air:</b> carbon dioxide reaches the danger limit.</li><li><b>Heat:</b> heat cannot leave the refuge for about six days.</li><li><b>Flood:</b> the power stays off long enough for the pumps to be drowned, about eight days.</li><li><b>The key:</b> support for you stays under ${V.removalSupport} for ${V.removalDays} days.</li></ul>`,
      `Each of these warns you first, and the worst alarms <b>stop time by themselves</b>.`] },
    { id: 'goals', ch: 'The situation', title: 'What winning means', glow: ['#goals'], text: [
      `Surviving is not enough. The year has <b>four goals</b>, shown at the top of the screen. A tick appears when one is met.`,
      () => $('goals').querySelector('.sum') && getComputedStyle($('goals').querySelector('.sum')).display !== 'none' ?
        `Here they are folded into one mark, <b>Goals</b>. <b>Rest the mouse on it</b> to read them.` : '',
      `<ul><li><b>Water:</b> the broken recovery plant is repaired.</li><li><b>Food:</b> the stores will last past year ${Math.round(V.foodTargetDays / 365.25)}.</li><li><b>One people:</b> everyone is on the roll, and no group has turned against you.</li><li><b>Apprentice:</b> at least one new person has learned a technician's skill.</li></ul>`,
      `Meet all four and the refuge has <b>held</b>.`] },

    // ---------------------------------------------------------------- the screen
    { id: 'map', ch: 'The screen', title: 'The refuge, cut open', text: [
      `The middle of the screen is Sotto seen from the side: seven levels, joined by the ladder in the middle. The people you see are the ${V.people} inside.`,
      `To look around: <b>scroll</b> to zoom, <b>drag the rock</b> to move, <b>double-click</b> a room to look closely, and press ${k('H')} to see everything again.`,
      `With nobody selected, <b>click a room</b> to read what it is for.`] },
    { id: 'time', ch: 'The screen', title: 'Time', glow: ['.speeds'], text: [
      `The buttons at the bottom right <b>pause</b>, <b>play</b>, and run <b>faster</b>. A day takes about four seconds at normal speed.`,
      `Keys: ${k('space')} pauses and plays, ${k('1')} ${k('2')} ${k('3')} set the speed.`,
      `You can give every order while paused, and people will carry it out. Pause whenever you need to think.`] },
    // ---------------------------------------------------------------- technicians
    { id: 'techs', ch: 'Your technicians', title: 'Nine people who can fix things', glow: ['#roster'], text: [
      `The nine faces at the bottom are your <b>technicians</b>. The colour is the trade: <b class="swatch" style="background:#4aa3df">blue</b> water fitters, <b class="swatch" style="background:#e8b63c">yellow</b> electricians, <b class="swatch" style="background:#4fc4a0">green</b> air technicians.`,
      `Outside their own trade they work at about a quarter of the speed. The line under each name says what they are doing.`,
      `The small bar is <b>tiredness</b>. A spent technician stops to rest and returns by themselves. They can also be hurt or fall ill. <b>Rest the mouse on a face</b> to read that person's strength.`] },
    { id: 'select', ch: 'Your technicians', title: 'Pick someone', pulse: { agent: 'w1' }, glow: ['.chip[data-id="w1"]'], text: [
      `Orders take two clicks: <b>first the person, then the room</b>.`,
      `Teresa is your fastest water fitter.`],
      task: `Click <b>Teresa</b> in the row at the bottom.`, done: c => c.selected === 'w1' },
    { id: 'plant', ch: 'Your technicians', title: 'Send her to work', pulse: { room: 'pump', agent: 'w1' }, text: [
      `Teresa's card is now above the refuge: her strength, how tired she is, and buttons to rest her, put her on rounds or have her teach.`,
      `The broken water plant is the <b>Recovery</b> room, on level 6 at the bottom right. It is marked in gold.`],
      task: `With Teresa selected, click the <b>Recovery</b> room.<span class="mouse-only"> (Dragging her there works too.)</span>`, done: c => on(c, 'plant', ['w1']) === 1 },
    { id: 'wheel', ch: 'Your technicians', title: 'Repairing the water plant', text: [
      `This is the longest job of the year, and it goes in stages:`,
      `<ul><li><b>Find the fault</b> (a few days).</li><li><b>Make a new pump wheel</b> on the bench (the long part).</li><li><b>Test it.</b> A wheel can fail, and part of the work must be done again.</li><li><b>Fit it</b> and start the water.</li></ul>`,
      `It is usually done after about three months, never before day ${V.plantRange[0]}, and the water you have lasts about four. It is a race: start at once and keep people on it.`] },
    { id: 'fitters', ch: 'Your technicians', title: 'All three fitters', pulse: { room: 'pump', agent: 'w2' }, glow: ['.chip[data-id="w2"]', '.chip[data-id="w3"]'], text: [
      `The other water fitters are <b>Paolo</b> and <b>Mitts</b>.`,
      `Three people on one job is the most that helps. A fourth mostly gets in the way.`],
      task: `Send <b>Paolo</b> and <b>Mitts</b> to the Recovery room too.`, done: c => on(c, 'plant', ['w2', 'w3']) === 2 },
    { id: 'restart', ch: 'Your technicians', title: 'Restart the reactors', pulse: { room: 'reactor', agent: 'p1' }, glow: ['.chip[data-id="p1"]', '.chip[data-id="p2"]'], text: [
      `While on battery, nothing can grow and the bench works at a quarter speed.`,
      `The reactors are in <b>il Nocciolo</b>, on level 6, left of the ladder.`],
      task: `Send two electricians, <b>Gaunt</b> and <b>Specs</b>, to <b>il Nocciolo</b>.`, done: c => c.s.restarted || on(c, 'inspect', ['p1', 'p2']) === 2,
      // with the series timings the restart day is fixed, so there is nothing to send them for
      series: { title: 'The reactors come back by themselves', pulse: { room: 'reactor' }, glow: [], task: null, done: null, text: [
        `While on battery, nothing can grow and the bench works at a quarter speed.`,
        `The reactors are in <b>il Nocciolo</b>, on level 6, left of the ladder. With the series timings they restart on <b>day ${V.seriesPicks.restartDay}</b> whatever is done, so the electricians are better kept for rounds and, later, the switchgear.`] } },
    { id: 'coolers', ch: 'Your technicians', title: 'Haul out the coolers', pulse: { room: 'winch', agent: 'a1' }, glow: ['.chip[data-id="a1"]', '.chip[data-id="a2"]'], text: [
      `The coolers are pulled out from the <b>Cooler winch</b>, on level 1 at the top.`,
      `The work counts for more once the reactors are running, but starting now still helps.`],
      task: `Send two air technicians, <b>Shorty</b> and <b>Braids</b>, to the <b>Cooler winch</b>.`, done: c => c.s.sinkBack || on(c, 'coolers', ['a1', 'a2']) === 2 },

    // ---------------------------------------------------------------- everyone else
    { id: 'winch', ch: 'Everyone else', title: 'Twenty more pairs of hands', pulse: { room: 'winch' }, glow: ['.stepper[data-key="winch"]'], text: [
      `Besides the technicians, <b>${V.hands} other adults</b> can work. You do not click them one by one: use the <b>−</b> and <b>+</b> shown in a work room. The number between is how many are there.`,
      `The winch takes up to ${V.handCaps.winch}. Cranking is exactly what they are good for.`],
      task: `Press <b>+</b> in the Cooler winch until <b>6</b> people are on it.`, done: c => c.s.sinkBack || c.s.hands.winch >= 6 },
    { id: 'bench', ch: 'Everyone else', title: 'Help at the bench', pulse: { room: 'bench' }, glow: ['.stepper[data-key="shop"]'], text: [
      `People at the <b>Bench</b> (level 6) help the fitters make and fit the pump wheel. They cannot find the fault for them.`],
      task: `Put <b>6</b> people on the Bench.`, done: c => c.s.hands.shop >= 6 },
    { id: 'care', ch: 'Everyone else', title: 'Look after people', pulse: { room: 'care' }, glow: ['.stepper[data-key="care"]'], text: [
      `The <b>Care corner</b> is where people sit with the sick and the grieving. Every pair of hands there raises everyone's trust a little, every day. It is the cheapest way to keep support up.`],
      task: `Put <b>4</b> people in the Care corner.`, done: c => c.s.hands.care >= 4 },
    { id: 'grow', ch: 'Everyone else', title: 'The grow bay, later', pulse: { room: 'grow' }, text: [
      `The fourth place for hands is the <b>Grow bay</b>. It stays dark until the coolers are out.`,
      `<b>When the coolers are out, move your winch people to the grow bay</b>, and send an <b>air technician</b> there to repair it. Your food goal depends on both.`] },
    { id: 'others', ch: 'Everyone else', title: 'The rest of the technicians', text: [
      // it names only those still without orders: the player may already have sent Cap or Greybeard somewhere
      c => `${unordered(c, idle(c, ['p3', 'a3'], ['rest']))} Put them on <b>rounds</b>: they walk the machines, repair what breaks, and make breakdowns in their own trade rarer. A water fitter protects the cooling pumps, an electrician the inverter, an air technician the air plant and chillers.`],
      // only those still without orders: an order the player has already given is not undone
      task: `Press <b>Put them on rounds</b>.`, button: 'Put them on rounds', run: c => c.rounds(idle(c, ['p3', 'a3'], ['rest'])), done: c => !idle(c, ['p3', 'a3'], ['rest']).length,
      // with the series timings the electricians have no restart to work on, so they go on rounds too
      series: { text: [
        c => `${unordered(c, idle(c, ['p1', 'p2'], ['rest', 'inspect']).concat(idle(c, ['p3', 'a3'], ['rest'])), true)} Put them on <b>rounds</b>: they walk the machines, repair what breaks, and make breakdowns in their own trade rarer. A water fitter protects the cooling pumps, an electrician the inverter, an air technician the air plant and chillers.`],
        run: c => c.rounds(idle(c, ['p3', 'a3'], ['rest']).concat(idle(c, ['p1', 'p2'], ['rest', 'inspect']))),
        done: c => !idle(c, ['p3', 'a3'], ['rest']).length && !idle(c, ['p1', 'p2'], ['rest', 'inspect']).length } },
    { id: 'faults', ch: 'Everyone else', title: 'When something breaks', text: [
      `A broken machine puts a red <b>!</b> on its room. Click the <b>!</b> to send the best person, or select someone first to send them.`,
      `There are only a few <b>spare parts</b>. Without a spare, a repair takes twice as long.`,
      `A <b>cooling pump</b> fault is the most urgent of all: heat builds up within days.`] },
    { id: 'jobs', ch: 'Everyone else', title: 'Other work worth doing', text: [
      `Send a technician to these rooms when you can spare one:`,
      `<ul><li><b>Switchgear:</b> repair the grid for more power (electricians).</li><li><b>Grow bay:</b> repair it for more food (air technicians).</li><li><b>Archive and teaching:</b> they train an apprentice in their own trade. It takes about two months of teaching, and it meets a goal.</li><li><b>Bunks or care corner:</b> rest.</li></ul>`] },

    { id: 'todo', ch: 'Everyone else', title: 'Your list of things to do', glow: ['#todobtn'], text: [
      `The <b>To do</b> button at the top right lists everything that needs you now: a breakdown, a job nobody is on, people turning against you.`,
      `Each item has <b>buttons that deal with it</b>: send a named person, add hands, open the council, or show the room. An item disappears once it is dealt with.`,
      `It opens by itself on a serious alarm, and clicking any message opens it too.`],
      task: `Open <b>To do</b> (or <kbd>N</kbd>), read it, and close it when you like.`, done: c => !!c.flags.todo || !!(window.Notices && window.Notices.open) },          // it may be open already: a clicked message opens it too

    // ---------------------------------------------------------------- what to watch
    { id: 'gauges', ch: 'The six gauges', title: 'Six things to watch', glow: ['#gauges', '#objective'], text: [
      `The six rings at the top are the state of the refuge. <b>Amber</b> means act soon, <b>red</b> means act now. <b>Rest the mouse on any ring</b> for the details.`,
      `Beside them, the <b>NOW</b> line names the most pressing thing to do. If you are ever lost, read it.`,
      `The next six steps explain each ring.`] },

    // ---------------------------------------------------------------- the six gauges
    { id: 'water', ch: 'The six gauges', title: 'Water', glow: ['#g-water'], text: [
      `The cistern holds <b>${n(V.cisternL)} litres</b>. The plant that cleans and returns used water was broken by the shaking, so the cistern only goes down.`,
      `The number is the <b>days of water left</b> at today's use. Once the plant is repaired, the cistern fills again and the ring shows ∞.`,
      `If time runs short, the council can <b>ration water</b>.`] },
    { id: 'ice', ch: 'The six gauges', title: 'Ice', glow: ['#g-heat'], text: [
      `Reactors make power, and also heat. The coolers that should throw the heat away are folded up on the surface.`,
      `Until your people haul them out, the heat goes into a store of <b>ice</b>. Once the reactors run, that ice lasts only about <b>a month</b>. When it is gone the reactors shut down.`,
      `While they are down the ring shows how much ice is left; once they run, the days it will last.`,
      `<b>Get the coolers out before the ice is gone.</b>`] },
    { id: 'air', ch: 'The six gauges', title: 'Air', glow: ['#g-air'], text: [
      `The air plant can clean the breath of <b>${V.airRating} people</b>. There are ${V.people}.`,
      `A stock of chemicals, <b>${V.chemDays} days</b> of it, covers the difference, and covers every breakdown too. <b>It is never refilled.</b>`,
      `The number is how many <b>days it lasts at today's use</b>. On battery it must clean all the air; once the reactors run it only covers the gap, and lasts far longer, until an air plant fault makes it carry everything again.`,
      `Green plants clean air as well, so a lit grow bay makes the stock last longer.`] },
    { id: 'power', ch: 'The six gauges', title: 'Power', glow: ['#g-power'], text: [
      `The reactors are shut down, so the refuge is running on its <b>battery</b>. The number is the days it has left.`,
      `They can restart between about <b>day 2 and day 9</b>. Electricians working there bring that day closer. Then the ring shows power in kilowatts.`,
      `The damaged switchgear lets only part of the power through until someone repairs it.`],
      series: { text: [
        `The reactors are shut down, so the refuge is running on its <b>battery</b>. The number is the days it has left.`,
        `With the series timings they restart on <b>day ${V.seriesPicks.restartDay}</b>, whatever is done. Then the ring shows power in kilowatts.`,
        `The damaged switchgear lets only part of the power through until someone repairs it.`] } },
    { id: 'food', ch: 'The six gauges', title: 'Food', glow: ['#g-food'], text: [
      `There are many years of food in the long store. The number is the <b>year in which it runs out</b> at today's rate.`,
      `It must reach past year ${Math.round(V.foodTargetDays / 365.25)}. Two things help: a <b>grow bay</b> that is lit and tended (only possible once the coolers are out), and smaller <b>rations</b>.`] },
    { id: 'support', ch: 'The six gauges', title: 'Support', glow: ['#g-trust'], text: [
      `This is how far people still accept you. It mixes the trust of three groups: the <b>vetted</b> (${V.groups.vetted}), the <b>staff</b> (${V.groups.staff}) and the <b>unrecorded</b> (${V.groups.unrecorded}, who are not on the list at all and count only once they are put on it).`,
      `Rations, long shifts, dim lights, shortages and unfair answers wear it down. Care for people and visible progress build it up.`,
      `Under <b>${V.removalSupport}</b> for ${V.removalDays} days and the key is taken from you.`] },

    // ---------------------------------------------------------------- time and decisions
    { id: 'cards', ch: 'Decisions', title: 'People will bring you decisions', text: [
      `Now and then time stops and a card appears: someone needs an answer.`,
      `Each choice shows what it costs. <b><i class="ic ic-up"></i> <i class="ic ic-down"></i></b> mean trust rising or falling, for everyone or for one group. It also shows people kept busy, things lost, and the <b>chance of something going wrong</b>.`,
      `Read them. There is rarely a free answer.`] },
    { id: 'play', ch: 'Decisions', title: 'Start the clock', glow: ['[data-speed="1"]'], text: [
      `You have given your first orders. Let the days run and watch people walk to their work.`],
      task: `Press <b>play</b> (or ${k('space')}).`, done: c => c.speed > 0 },
    { id: 'watch', ch: 'Decisions', title: 'The first days', glow: ['#custode'], text: [
      `Messages appear at the top right, and <b>CUSTODE</b>, the refuge's machine, reports at the bottom left.`,
      `If a card appears, answer it. If an alarm stops time, press play again.`],
      task: `Let time run to <b>day 4</b>.`, done: c => c.s.day >= 4 && !c.modal, after: c => c.pause() },

    // ---------------------------------------------------------------- the council
    { id: 'council', ch: 'The council', title: 'Rations and power need a vote', glow: ['#councilbtn'], text: [
      `Some things you cannot simply order: water and food rations, the lights in the living quarters, power for the bench and the grow lamps. The <b>council</b> votes on them.`],
      task: `Open the <b>Council</b> (button at the bottom right, or ${k('C')}).`, done: c => !!c.flags.councilOpen,
      after: c => { if (c.modal === 'council') delete c.flags.councilClosed; } },          // an earlier visit does not count for the next step
    { id: 'levers', ch: 'The council', title: 'Two votes that save the water', text: [
      `At the top: the three groups, their mood, and how many would vote yes. The unrecorded have <b>no vote</b> unless they are put on the roll.`,
      `<b>By vote:</b> change a setting and you see the likely count before you call it. If a vote fails, the council will not sit again for three days.`,
      `<b>Standing orders</b>, below, are yours alone: long shifts (faster work, but injuries and anger), who does the heavy work, whether tired people rest, and letting CUSTODE find faults.`,
      `<b>Now make two changes.</b> A small water cut, kept up early, stretches the cistern by weeks, and the bench given priority makes the wheel sooner. Without them the race is often lost.`],
      task: `Set <b>Water ration</b> to <b>Washing cut</b> and <b>Bench power</b> to <b>Priority</b>, press <b>Call the vote</b>, then <b>Close</b>. If the vote fails, skip this step and try again in three days.`, done: c => (c.s.plant.stage === 'done' || (c.s.policy.water >= 1 && c.s.policy.workshop >= 2)) && c.modal !== 'council' },
    { id: 'roll', ch: 'The council', title: 'A question that is coming', text: [
      `Around <b>day 15</b> someone will ask whether the eight unrecorded people count. Think about it beforehand: the goal <b>One people</b> cannot be met unless they are put on the roll.`,
      `When the water runs again, come back and <b>lift the cut</b>: every day on it costs trust.`] },
    { id: 'custode', ch: 'The council', title: 'Ask the machine', glow: ['#custode'], text: [
      `CUSTODE measures the water, the ice, the air and the food. It does not lie when asked. It will not tell you what to do, and it cannot see everywhere.`,
      `Its box is small: <b>click it to read everything it has said in full</b>, and to ask.`],
      // its corner moves with the window's shape (bottom left, top left in a narrow window, right on a phone)
      task: `Click <b>CUSTODE</b>, lit up in its corner, and ask it a question.`, done: c => !!c.flags.asked },
    { id: 'plan', ch: 'Ready', title: 'A plan for the year', text: [
      `<ul><li>Keep all three fitters on the water plant until it runs, water on a washing cut and the bench on priority; then lift the cut.</li><li>Get the coolers out, then move the winch people to the grow bay and send an air technician to repair it.</li><li>Repair faults at once.</li><li>Keep four people in the care corner.</li><li>Put everyone on the roll.</li><li>Once water runs, set someone to teaching.</li></ul>`,
      `Watch the <b>NOW</b> line. <b>How to play</b>, in the menu, has the controls again. The year is yours.`], finish: 'Take the key' }
  ];
  /* the rooms each step is talking about: they stay lit and the rest of the refuge falls into shadow */
  const ROOMS = {
    water: ['cistern', 'pump'], ice: ['ice', 'winch'], air: ['air'], power: ['reactor', 'grid'], food: ['store', 'grow'], support: ['care', 'council', 'mess'],
    plant: ['pump'], wheel: ['pump', 'bench'], fitters: ['pump'], restart: ['reactor'], coolers: ['winch'], winch: ['winch'], bench: ['bench'], care: ['care'], grow: ['grow'],
    faults: ['reactor', 'grid', 'air', 'ice'], jobs: ['grid', 'grow', 'school', 'resA'], council: ['council'], custode: ['core']
  };
  let shade = 0, last = '';
  function spot(stage) {
    const box = $('spot');
    if (!box) return;
    const s = current(), list = (s && ROOMS[s.id]) || [];
    const want = stage && list.length && !$('coach').hidden ? 1 : 0;
    $('stage').classList.toggle('spotting', want === 1);
    shade += (want - shade) * 0.14;
    if (want) last = list.join();
    if (shade < 0.02) { if (!box.hidden) { box.hidden = true; for (const t of document.querySelectorAll('.tag.dim')) t.classList.remove('dim'); } return; }
    box.hidden = false;
    const r = $('stage').getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
    if (box.width !== w || box.height !== h) { box.width = w; box.height = h; }
    const c = box.getContext('2d'), lit = last.split(',');
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, w, h);
    c.fillStyle = `rgba(3, 2, 2, ${0.76 * shade})`; c.fillRect(0, 0, w, h);
    const quads = stage ? lit.map(id => stage.roomQuad(id)).filter(Boolean) : [];
    const path = q => { c.beginPath(); q.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x - r.left, p.y - r.top)); c.closePath(); };
    c.globalCompositeOperation = 'destination-out';
    c.shadowColor = '#000'; c.shadowBlur = 18; c.fillStyle = '#000';
    for (const q of quads) { path(q); c.fill(); }
    c.shadowBlur = 0; c.globalCompositeOperation = 'source-over';
    c.strokeStyle = `rgba(255, 214, 100, ${0.9 * shade})`; c.lineWidth = 2.5;
    for (const q of quads) { path(q); c.stroke(); }
    for (const t of document.querySelectorAll('.tag')) t.classList.toggle('dim', want === 1 && !lit.includes(t.dataset.room));
  }
  const AT = id => STEPS.findIndex(s => s.id === id);

  let host = null, shown = '', wasDone = false, timer = 0;
  const state = () => host.tut();
  /* a step may read differently with the series timings (PRM-SCN-006): its `series` fields replace the usual ones */
  const series = () => { const c = host && host.context(); return !!(c && c.s && c.s.scenario === 'series'); };
  const current = () => { const t = host && state(), st = t ? STEPS[AT(t.step)] || null : null; return st && st.series && series() ? Object.assign({}, st, st.series) : st; };

  function context() { const t = state(); return Object.assign(host.context(), { flags: t.flags || (t.flags = {}) }); }

  function go(i) {
    clearTimeout(timer); timer = 0;
    const t = state();
    if (!t) return;
    if (i >= STEPS.length) { host.set(null); return render(); }
    t.step = STEPS[Math.max(0, i)].id;
    shown = '';
    render();
    host.save();
  }
  const next = () => {
    const s = current();
    if (!s) return;
    if (s.after) s.after(context());
    go(AT(s.id) + 1);
  };

  /* called after anything the player does, and every few frames: has the task been done? */
  function check() {
    const s = current();
    if (!s || !s.done || timer || wasDone) return;
    if (s.done(context())) {
      const box = $('coach'), task = box.querySelector('.task');
      if (task) { task.classList.add('ok'); task.innerHTML = 'Done'; }
      host.sound('good');
      timer = setTimeout(next, 900);
    }
  }

  function render() {
    const box = $('coach'), s = current();
    const was = document.body.classList.contains('coaching');
    const showing = !!s && host.context().screen === 'game';
    box.hidden = !showing;
    document.body.classList.toggle('coaching', showing);
    if (was !== showing) host.layout(showing);
    light();
    if (!showing) { shown = ''; return; }
    place();
    if (shown === s.id) return;
    shown = s.id;
    const i = AT(s.id);
    wasDone = !!(s.done && s.done(context()));          // already true on arrival: offer Next, do not jump
    const say = window.Mobile && window.Mobile.touch ? window.Mobile.words : x => x;
    box.innerHTML = `<small><span>${s.ch}</span><b>Step ${i + 1} of ${STEPS.length}</b></small><i class="prog"><i style="width:${100 * (i + 1) / STEPS.length}%"></i></i><h3>${s.title}</h3>` +
      `<div class="words">${s.text.map(p => typeof p === 'function' ? p(context()) : p).filter(Boolean).map(p => p.startsWith('<ul') ? say(p) : `<p>${say(p)}</p>`).join('')}</div>` +
      (s.task ? `<div class="task${wasDone ? ' ok' : ''}">${wasDone ? 'Already done' :`<b>Your turn</b> ${say(s.task)}`}</div>` : '') +
      '<div class="row"></div>';
    const row = box.lastChild;
    // a phone has no room for both: a step with something to do shrinks to a strip over the refuge
    const phone = !!(window.Mobile && window.Mobile.phone);
    box.classList.toggle('mini', phone && !!(s.task || s.run) && !wasDone);
    host.layout(true);
    const button = (label, cls, fn) => { const b = document.createElement('button'); b.textContent = label; b.className = cls; b.onclick = e => { e.stopPropagation(); fn(b); }; row.append(b); return b; };
    let sure = false;
    // asking to be sure keeps the label short: a longer one pushed the other buttons onto a second row
    button('Skip all', 'skip', b => { if (!sure) { sure = true; b.textContent = 'Skip all?'; b.dataset.tip = window.Mobile.touch ? 'Tap again to skip the lesson' : 'Click again to skip the lesson'; return; } host.skip(AT(s.id) <= AT('others')); render(); });
    if (i > 0) button('Back', '', () => { host.sound('click'); go(i - 1); });
    if (s.run && !wasDone) button(s.button, 'primary', () => { host.sound('click'); s.run(context()); check(); });
    else if (s.finish) button(s.finish, 'primary', () => { host.sound('good'); host.set(null); render(); host.save(); });
    else if (!s.task && !s.run) button('Next', 'primary', () => { host.sound('click'); next(); });
    else if (wasDone) button('Next', 'primary', () => { host.sound('click'); next(); });
    else button('Skip step', '', () => { host.sound('click'); next(); });
    if (phone && (s.task || s.run)) {
      const more = button(box.classList.contains('mini') ? 'Why?' : 'Shrink', 'more', b => { box.classList.toggle('mini'); b.textContent = box.classList.contains('mini') ? 'Why?' : 'Shrink'; host.layout(true); });
      row.prepend(more);
    }
    box.querySelector('.words').scrollTop = 0;
  }

  /* the column sits at the left of the picture, between the two bars */
  function place() {
    const box = $('coach'), r = $('stage').getBoundingClientRect();
    if (!r.height) return;
    box.style.top = (r.top + 4) + 'px';
    box.style.maxHeight = (r.height - 8) + 'px';
  }

  function light() {
    const s = current(), want = new Set();
    if (s && host.context().screen === 'game') for (const q of s.glow || []) for (const e of document.querySelectorAll(q)) want.add(e);
    for (const e of document.querySelectorAll('.tut-glow')) if (!want.has(e)) e.classList.remove('tut-glow');
    for (const e of want) e.classList.add('tut-glow');
  }

  window.Lesson = {
    first: STEPS[0].id,
    init(h) { host = h; window.addEventListener('resize', () => { if (!$('coach').hidden) place(); }); },
    render, check, light, spot,
    /* a new game or a loaded one: forget what was on screen; a step from an older version starts the lesson over */
    reset() { clearTimeout(timer); timer = 0; shown = ''; const t = host.tut(); if (t && AT(t.step) < 0) t.step = STEPS[0].id; render(); },
    note(flag) { const t = host && state(); if (!t) return; (t.flags || (t.flags = {}))[flag] = true; check(); },
    get pulse() { const s = current(); return s ? s.pulse || null : null; }
  };
})();
