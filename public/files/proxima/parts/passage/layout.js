/* PROXIMA II: Passage. The ship plan: 16 rooms in one set of metre coordinates (x east, z south, y up), the doors between them,
   the props in each room (with footprints for collision), the fixed cameras, the practical lights and the item spawns.
   DOM-free: world.js reads the footprints and doors for collision and movement, rooms3d.js reads the same list to build what you see.
   Constants: SOURCE (GAME_DESIGN 3.2 and GAMEPLAY_V2 3), MODEL (a game assumption), TUNING (balance only). */
(function (root) {
  'use strict';
  const L = {};

  L.WALL = 0.2;                                  // MODEL: wall thickness, m (a room's interior is its rectangle inset by half of it)
  L.PLAYER_R = 0.26;                             // MODEL: body radius, m
  L.CELL = 0.25;                                 // TUNING: navigation grid, m

  /* footprints of props, local (width along x, depth along z), metres. 0 = no collision (wall mounts, ceiling pieces, decals). */
  L.PT = {
    console: [1.8, 0.9], console2: [1.2, 0.8], rack: [0.9, 0.7], bunk: [2.1, 1.0], locker: [0.6, 0.55], lockers: [1.8, 0.55], crate: [0.9, 0.9], crates: [1.0, 1.0],
    table: [2.4, 1.0], tableL: [3.4, 1.1], bench: [2.2, 0.4], chair: [0.5, 0.5], pod: [2.3, 1.1], bed: [2.0, 0.95], drawers: [2.8, 0.7], shelf: [2.4, 0.55],
    desk: [1.8, 0.9], counter: [3.2, 0.8], stove: [1.4, 0.9], bench_w: [2.4, 0.95], lathe: [2.0, 0.9], rackplant: [3.0, 1.1], tank: [1.6, 1.6], reactor: [4.2, 4.2],
    safe: [0.6, 0.5], couch: [2.0, 0.9], ctable: [4.2, 4.2], cchair: [0.7, 0.7], scope: [1.0, 1.0], pump: [1.2, 1.0], coupling: [0.7, 0.7], cage: [2.4, 2.4], stack: [2.8, 0.6],
    planter: [1.6, 0.8], shield: [1.4, 1.0], cart: [1.2, 0.7], pillar: [0.6, 0.6], pipefloor: [0, 0], dock: [0.7, 0.5], suitlocker: [1.2, 0.55], mist: [0, 0],
    // wall mounts and the rest: no footprint
    panel: [0, 0], beacon: [0, 0], term: [0, 0], board: [0, 0], sign: [0, 0], window: [0, 0], cam: [0, 0], vent: [0, 0], strip: [0, 0], pipe: [0, 0], hatch: [0, 0], lever: [0, 0],
    screen: [0, 0], decal: [0, 0], door_panel: [0, 0], tapes: [0, 0], cable: [0, 0], notice: [0, 0], dome: [0, 0], vdoor: [0, 0], scratch: [0, 0], radio: [0.8, 0.6], npcspot: [0, 0]
  };

  /* ---------- rooms ---------- */
  // h: ceiling height. grid: power tier (0 = always, 3 = first to go dark). hazard: 'rad' | 'vacuum' | 'cold'. mood: lighting key for rooms3d.
  const R = (id, name, x0, z0, x1, z1, h, o) => Object.assign({ id, name, x0, z0, x1, z1, h, grid: 1, props: [], lights: [], cams: [], items: [], npcs: [] }, o);
  L.ROOMS = {};
  const add = (r) => { L.ROOMS[r.id] = r; return r; };

  /* corridor cameras: one at each end, up in the corner, looking along; the cut is at the middle */
  function corridorCams(r, endCut) {
    const mid = endCut == null ? (r.x0 + r.x1) / 2 : endCut, cz = (r.z0 + r.z1) / 2;
    return [
      { p: [r.x0 + 0.45, 2.4, r.z0 + 1.25], t: [mid + 2.5, 0.9, cz + 0.1], fov: 50, near: 0.7, zone: [r.x0, r.z0, mid, r.z1] },       // v0.5: the lens moved off the north wall (0.45 m from it, with a 1.5 m near clip, the left fifth of the picture was black void)
      { p: [mid - 3.2, 2.45, r.z0 + 1.2], t: [r.x1 - 1.0, 0.9, cz + 0.1], fov: 50, near: 0.7, zone: [mid, r.z0, r.x1, r.z1] }     // v0.5: both lenses look the same way (east), so a cut only moves the view 3 m on and the held key never changes meaning; the second used to stand at the east end looking back, and the body walked into the lens and out of the picture (cropped for the last 2 m before the door)
    ];
  }
  const strip = (x, z, len, r, y) => ({ t: 'strip', x, z, r: r || 0, len, y });
  const amber = 0xffb869, cold = 0x9db8ff, red = 0xff4a38, green = 0x7fd9a6;

  /* ---- 1. arrival cryo bay (the old "vault": controller, embryo manifest, pod bank 3, inner door) ---- */
  add(R('cryo', 'Arrival cryo bay', -10, -3, 0, 7, 3.4, { grid: 0, sign: 'CRYO 1', mood: 'cryo', fog: 0x0b1118,
    props: [
      { t: 'pod', x: -8.2, z: -1.9, r: 0, open: true, id: 'pod0' }, { t: 'pod', x: -5.2, z: -1.9, r: 0 }, { t: 'pod', x: -2.4, z: -1.9, r: 0, i: { id: 'poi:v_pods', label: 'Look at pod bank 3', reach: 1.6 } },
      { t: 'pod', x: -8.2, z: 5.9, r: 180 }, { t: 'pod', x: -5.2, z: 5.9, r: 180, dead: true }, { t: 'pod', x: -2.4, z: 5.9, r: 180 },
      { t: 'console', x: -5.2, z: 2.0, r: 0, screen: 'ctrl', i: { id: 'poi:v_ctrl', label: 'Read vault controller' } },
      { t: 'lockers', x: -9.55, z: 1.2, r: 90, id: 'lk_cryo_a', i: { id: 'locker:lk_cryo_a', label: 'Duty locker', reach: 1.1 }, c: ['cells'], stash: true },
      { t: 'lockers', x: -9.55, z: 3.6, r: 90, id: 'lk_cryo_b', i: { id: 'locker:lk_cryo_b', label: 'Duty locker', reach: 1.1 }, c: ['card1'], stash: true },
      { t: 'term', x: -9.85, z: -0.6, r: 90, screen: 'tag', i: { id: 'poi:v_tag', label: 'Read embryo manifest' } },
      { t: 'lever', x: -0.12, z: 3.3, r: -90, i: { id: 'lever:cryo', label: 'Pull emergency release', reach: 1.7 } },
      { t: 'vdoor', x: -0.12, z: 5.2, r: -90, i: { id: 'poi:v_door', label: 'Inspect the cold-store hatch', reach: 1.5 } },
      { t: 'sign', x: -5.2, z: -2.88, r: 0, text: 'CRYO BAY 1', sub: 'AUTHORISED PERSONNEL' }, { t: 'pipe', x: -9.5, z: -2.7, len: 9.6, r: 0, y: 3.05 },
      { t: 'pipe', x: -9.5, z: 6.7, len: 9.6, r: 0, y: 3.05 }, { t: 'vent', x: -0.35, z: 6.0, r: -90 }, { t: 'cam', x: -9.2, z: -2.5, r: 45, y: 3.2, id: 'cam_cryo' },
      { t: 'crate', x: -0.7, z: -2.2, r: 8 }, { t: 'cable', x: -4.0, z: 0.0, r: 0, len: 3 }
    ],
    lights: [{ x: -5.2, y: 3.2, z: 2.0, c: 0xcfe0ff, i: 28, d: 12, s: 1, key: 1 }, { x: -8.2, y: 1.6, z: -1.2, c: 0x6fd0ff, i: 4, d: 4 }, { x: -2.4, y: 1.6, z: 5.2, c: 0x6fd0ff, i: 4, d: 4 }, { x: -0.8, y: 2.6, z: 1.8, c: amber, i: 8, d: 6 }],
    cams: [
      { p: [-4.2, 3.0, 6.5], t: [-7.4, 0.8, 1.2], fov: 56, near: 0.6, zone: [-10, -3, -4.5, 7] },
      { p: [-8.9, 3.0, 6.4], t: [-1.2, 0.8, 1.9], fov: 54, near: 0.5, zone: [-4.5, -3, 0, 7] }       // v0.41: from the west side, so the exit wall (door, lever, inner hatch) faces the lens (it stood on that wall and saw the door edge-on)
    ],
    items: [{ id: 'sp_tester', it: 'tester', x: -0.7, z: -2.2, y: 0.95, hint: 'pressure tester, left on a crate' }],
    npcs: []
  }));

  /* ---- 2.-4. ring corridors A, B, C (one curved ring, here drawn straight; 3.5 m wide) ---- */
  const ringA = add(R('ringA', 'Ring corridor A', 0, 0, 12, 3.5, 2.8, { grid: 1, sign: 'RING A', mood: 'amber', fog: 0x120e08,
    props: [
      { t: 'pipe', x: 0.2, z: 0.35, len: 11.6, r: 0, y: 2.5 }, { t: 'pipe', x: 0.2, z: 0.75, len: 11.6, r: 0, y: 2.62 }, { t: 'cable', x: 0.5, z: 3.3, len: 11, r: 0, y: 2.2 },
      { t: 'board', x: 9.2, z: 0.12, r: 0, i: { id: 'poi:r_notice', label: 'Read the notice board', reach: 1.5 } },
      { t: 'sign', x: 6, z: 0.12, r: 0, text: 'QUARTERS RING  S', sub: 'CRYO  W   /   RING B  E', y: 2.15 },
      { t: 'cart', x: 2.2, z: 2.7, r: 8 }, { t: 'lockers', x: 11.0, z: 3.2, r: 180, id: 'lk_ringA', i: { id: 'locker:lk_ringA', label: 'Corridor locker', reach: 1.1 }, c: [], stash: true },
      { t: 'cam', x: 11.4, z: 0.5, r: 135, y: 2.6, id: 'cam_ringA' }, { t: 'vent', x: 4.0, z: 0.12, r: 0 }, { t: 'scratch', x: 7.5, z: 0.12, r: 0 }
    ],
    lights: [{ x: 2.5, y: 2.65, z: 1.75, c: amber, i: 22, d: 8, s: 1, key: 1 }, { x: 6.5, y: 2.65, z: 1.75, c: amber, i: 20, d: 8, flick: 0.35 }, { x: 10.0, y: 2.65, z: 1.75, c: amber, i: 20, d: 8 }],
    items: [{ id: 'sp_cell_a', it: 'cells', n: 1, x: 2.2, z: 3.1, y: 0.62, hint: 'a lamp cell on the cart' }]
  }));
  ringA.cams = corridorCams(ringA);
  ringA.cams[0].p = [0.8, 2.6, 1.0]; ringA.cams[0].near = 0.5;   // v0.5b: the cryo door is at this end and the lens at z 1.25 (0.45 from the door plane) stood 0.5 m from the body as it came through. Now 1.45 m or more at and after the cut; z 1.0 with a 0.5 near clip keeps the north wall in view (z 0.6 showed a black wedge at the left of a wide stage).
  const ringB = add(R('ringB', 'Ring corridor B', 12, 0, 24, 3.5, 2.8, { grid: 1, sign: 'RING B', mood: 'amber', fog: 0x120e08,
    props: [
      { t: 'panel', x: 20.9, z: 0.14, r: 0, kind: 'fuse', i: { id: 'fuse', label: 'Open the fuse panel', reach: 1.4 } },
      { t: 'lockers', x: 21.8, z: 3.3, r: 180, id: 'lk_sec', kind: 'security', i: { id: 'locker:lk_sec', label: 'Security cabinet', reach: 1.1 }, c: ['rod'], need: 'card1' },
      { t: 'cam', x: 18, z: 1.75, r: 0, y: 2.7, id: 'cam_ringB', i: { id: 'poi:r_cam', label: 'Read camera node log', reach: 1.6 } },
      { t: 'decal', x: 15.2, z: 2.0, r: 0, kind: 'scuff', i: { id: 'poi:r_scuff', label: 'Look at the scuffed panel', reach: 1.0 } },
      { t: 'pipe', x: 12.2, z: 0.35, len: 11.6, r: 0, y: 2.5 }, { t: 'sign', x: 18, z: 0.12, r: 0, text: 'BRIDGE  N', sub: 'GALLEY  S', y: 2.15 },
      { t: 'crates', x: 21.9, z: 0.8, r: 20 }, { t: 'vent', x: 13.0, z: 3.38, r: 180 }, { t: 'cable', x: 12.4, z: 3.3, len: 11, r: 0, y: 2.2 }
    ],
    lights: [{ x: 14.5, y: 2.65, z: 1.75, c: amber, i: 22, d: 8, s: 1, key: 1, ckt: 'lights' }, { x: 19.0, y: 2.65, z: 1.75, c: amber, i: 20, d: 8, ckt: 'lights' }, { x: 22.5, y: 2.65, z: 1.75, c: amber, i: 20, d: 8, ckt: 'lights', flick: 0.2 }],
    items: [{ id: 'sp_fuse_b', it: 'fuse', x: 22.0, z: 0.55, y: 0.95, hint: 'a fuse on the crates' }]
  }));
  ringB.cams = corridorCams(ringB);
  const ringC = add(R('ringC', 'Ring corridor C', 24, 0, 36, 3.5, 2.8, { grid: 1, sign: 'RING C', mood: 'amber', fog: 0x0e0e12,
    props: [
      { t: 'window', x: 30.6, z: 0.1, r: 0, w: 3.4, h: 1.5, y: 0.95, id: 'win_ringC' }, { t: 'sign', x: 26, z: 0.12, r: 0, text: 'MEDBAY  S', sub: 'COUNCIL  E', y: 2.15 },
      { t: 'pipe', x: 24.2, z: 3.1, len: 11.6, r: 0, y: 2.5 }, { t: 'bench', x: 33.2, z: 0.55, r: 0 }, { t: 'lockers', x: 25.2, z: 3.2, r: 180, id: 'lk_ringC', i: { id: 'locker:lk_ringC', label: 'Corridor locker', reach: 1.1 }, c: ['cells'], stash: true },
      { t: 'cam', x: 35.4, z: 0.5, r: 135, y: 2.6, id: 'cam_ringC' }, { t: 'vent', x: 27.0, z: 0.12, r: 0 }, { t: 'cable', x: 24.4, z: 0.3, len: 11, r: 0, y: 2.2 }
    ],
    lights: [{ x: 26.5, y: 2.65, z: 1.75, c: amber, i: 20, d: 8, s: 1, key: 1, ckt: 'lights' }, { x: 33.5, y: 2.65, z: 1.75, c: amber, i: 20, d: 8, ckt: 'lights' }, { x: 30.6, y: 1.2, z: 0.6, c: 0x7fa0ff, i: 9, d: 7, win: 1 }],
    items: []
  }));
  ringC.cams = corridorCams(ringC);

  /* ---- 5. council chamber ---- */
  add(R('council', 'Council chamber', 36, -4.25, 48, 7.75, 4.2, { grid: 1, sign: 'COUNCIL', mood: 'council', fog: 0x0c0d12,
    props: [
      { t: 'ctable', x: 42, z: 1.75, r: 0, id: 'ctable' },
      { t: 'window', x: 47.88, z: 1.75, r: -90, w: 7.2, h: 2.6, y: 0.8, id: 'win_council' },
      { t: 'board', x: 42, z: -4.12, r: 0, big: true, kind: 'banner', text: 'THE COUNCIL OF THE ARK' },
      { t: 'chair', arms: true, col: '#6a3a30', x: 38.4, z: 1.75, r: 90, id: 'chair', chairSeat: true, i: { id: 'chair', label: 'Take the chair and call the council', reach: 1.5 } },
      { t: 'lockers', x: 36.55, z: -2.8, r: 90, id: 'lk_council', i: { id: 'locker:lk_council', label: 'Council locker (stash)', reach: 1.1 }, c: [], stash: true },
      { t: 'term', x: 36.15, z: 4.8, r: 90, screen: 'rota', i: { id: 'poi:b_chair', label: 'Read the captain\'s log', reach: 1.4 } },
      { t: 'pillar', x: 38.0, z: -3.6 }, { t: 'pillar', x: 38.0, z: 7.1 }, { t: 'pillar', x: 46.2, z: -3.6 }, { t: 'pillar', x: 46.2, z: 7.1 },
      { t: 'cam', x: 37.0, z: -3.6, r: 135, y: 3.9, id: 'cam_council' }
    ],
    lights: [{ x: 38.4, y: 3.3, z: 3.8, c: 0xffd8b0, i: 30, d: 12 }, { x: 44.0, y: 3.3, z: 5.0, c: 0xc8d4ff, i: 14, d: 12 }, { x: 42, y: 4.0, z: 1.75, c: 0xffd6a0, i: 60, d: 14, s: 1, key: 1 }, { x: 46.8, y: 1.8, z: 1.75, c: 0x7f9bff, i: 12, d: 10, win: 1 }, { x: 38, y: 2.4, z: 6.8, c: amber, i: 8, d: 7 }],
    cams: [
      { p: [47.2, 3.6, 7.0], t: [40.5, 0.9, 0.5], fov: 52, zone: [36, -5, 48, 8] }
    ],
    npcs: [{ role: 'elder', x: 44.6, z: 5.6, face: 200, pose: 'stand' }],
    items: [], councilCam: { p: [37.6, 2.55, 1.75], t: [43.6, 0.95, 1.75], fov: 48 }
  }));

  /* ---- 6. quarters ring ---- */
  add(R('quarters', 'Quarters ring', 0, 3.5, 12, 13.5, 2.8, { grid: 1, sign: 'QUARTERS', mood: 'warm', fog: 0x120d09,
    props: [
      { t: 'bunk', x: 1.7, z: 5.2, r: 90, id: 'bk1' }, { t: 'bunk', x: 1.7, z: 7.6, r: 90, id: 'bk2' }, { t: 'bunk', x: 1.7, z: 10.0, r: 90 , id: 'bk3' },
      { t: 'bunk', x: 10.3, z: 5.2, r: -90, id: 'bk4' }, { t: 'bunk', x: 10.3, z: 7.6, r: -90, id: 'bk5' }, { t: 'bunk', x: 10.3, z: 10.0, r: -90, id: 'bk6' },
      { t: 'table', x: 6, z: 8.2, r: 0 }, { t: 'chair', x: 5.0, z: 7.2, r: 180 }, { t: 'chair', x: 7.0, z: 7.2, r: 180 }, { t: 'chair', x: 5.0, z: 9.2, r: 0 },
      { t: 'lockers', x: 2.6, z: 13.2, r: 0, id: 'lk_q1', i: { id: 'locker:lk_q1', label: 'Personal lockers', reach: 1.1 }, c: ['chipA'], stash: true },
      { t: 'term', x: 11.85, z: 12.2, r: -90, screen: 'diary', i: { id: 'read:diary_q', label: 'Read the shared diary terminal', reach: 1.3 } },
      { t: 'board', x: 9.4, z: 13.38, r: 180, kind: 'shrine', i: { id: 'read:rota_q', label: 'Read the work rota', reach: 1.5 } },
      { t: 'pipe', x: 0.3, z: 3.8, len: 11.4, r: 0, y: 2.55 }, { t: 'sign', x: 6, z: 13.38, r: 180, text: 'ARCHIVE  S', sub: 'KEYPAD DOOR', y: 2.2 }, { t: 'cam', x: 11.3, z: 4.1, r: 135, y: 2.6, id: 'cam_q' }
    ],
    lights: [{ x: 6, y: 2.6, z: 5.6, c: 0xffc88a, i: 16, d: 8, s: 1, key: 1, ckt: 'lights' }, { x: 6, y: 2.6, z: 10.8, c: amber, i: 12, d: 8, flick: 0.12 }, { x: 1.2, y: 1.3, z: 7.6, c: 0xffe0b0, i: 3, d: 3 }],
    cams: [{ p: [0.6, 2.6, 4.0], t: [7, 0.7, 9.4], fov: 56, near: 2.2, zone: [0, 3.5, 12, 8.5] }, { p: [11.4, 2.6, 13.0], t: [4.5, 0.7, 6.5], fov: 56, near: 3.0, zone: [0, 8.5, 12, 13.5] }],
    items: [{ id: 'sp_fuse_q', it: 'fuse', x: 2.6, z: 9.6, y: 0.1, hint: 'a fuse that rolled under a bunk' }],
    npcs: []
  }));

  /* ---- 7. galley and commons ---- */
  add(R('galley', 'Galley and commons', 12, 3.5, 24, 13.5, 3.0, { grid: 1, sign: 'GALLEY', mood: 'warm', fog: 0x140d08,
    props: [
      { t: 'counter', x: 14.8, z: 4.3, r: 180, id: 'serving' }, { t: 'stove', x: 22.6, z: 5.0, r: -90 }, { t: 'shelf', x: 13.3, z: 5.0, r: 90, kind: 'pans' },
      { t: 'tableL', x: 15.2, z: 8.0, r: 0 }, { t: 'tableL', x: 21.2, z: 9.8, r: 0 }, { t: 'bench', x: 15.2, z: 6.7, r: 0 }, { t: 'bench', x: 15.2, z: 9.3, r: 180 }, { t: 'bench', x: 21.2, z: 8.5, r: 0 }, { t: 'bench', x: 21.2, z: 11.1, r: 180 },
      { t: 'crates', x: 13.2, z: 12.3, r: 8, id: 'cr_galley', i: { id: 'locker:cr_galley', label: 'Search the crates', reach: 1.3 }, c: ['cells', 'cells'], stash: true },
      { t: 'term', x: 12.15, z: 8.6, r: 90, screen: 'rota', i: { id: 'read:rota_g', label: 'Read the commons board', reach: 1.3 } },
      { t: 'board', x: 23.85, z: 8.0, r: -90, kind: 'menu', i: { id: 'read:menu_g', label: 'Read the ration chalkboard', reach: 1.5 } },
      { t: 'lockers', x: 22.8, z: 13.2, r: 0, id: 'lk_galley', i: { id: 'locker:lk_galley', label: 'Kitchen locker', reach: 1.1 }, c: [], stash: true },
      { t: 'pipe', x: 12.3, z: 3.8, len: 11.4, r: 0, y: 2.75 }, { t: 'sign', x: 18, z: 13.38, r: 180, text: 'GARDEN 2  S', sub: 'RING B  N', y: 2.4 }, { t: 'cam', x: 12.5, z: 4.0, r: 45, y: 2.8, id: 'cam_galley' }
    ],
    lights: [{ x: 16.5, y: 2.85, z: 8, c: 0xffc684, i: 24, d: 10, s: 1, key: 1, ckt: 'lights' }, { x: 21, y: 2.85, z: 10, c: amber, i: 14, d: 8, flick: 0.15 }, { x: 22.4, y: 1.4, z: 5.2, c: 0xff9a4a, i: 6, d: 4 }],
    cams: [{ p: [12.6, 2.85, 13.0], t: [19, 0.7, 6.8], fov: 56, zone: [12, 8.8, 24, 13.5] }, { p: [23.5, 2.85, 4.0], t: [16.5, 0.7, 9.4], fov: 56, near: 2.6, zone: [12, 3.5, 24, 8.8] }],
    items: [{ id: 'sp_chipB', it: 'chipB', x: 21.2, z: 9.8, y: 0.8, hint: 'a data chip left on a table' }]
  }));

  /* ---- 8. medbay and morgue ---- */
  add(R('medbay', 'Medbay and morgue', 24, 3.5, 34, 13.5, 3.0, { grid: 1, sign: 'MEDBAY', mood: 'clinic', fog: 0x0b1012,
    props: [
      { t: 'bed', x: 26.2, z: 6.0, r: 90, id: 'bed1', i: { id: 'bed', label: 'Lie down and rest', reach: 1.4 } }, { t: 'bed', x: 26.2, z: 8.2, r: 90 }, { t: 'bed', x: 31.6, z: 6.0, r: -90 }, { t: 'bed', x: 31.6, z: 8.2, r: -90, dead: true },
      { t: 'console', x: 29, z: 10.0, r: 0, screen: 'ledger', i: { id: 'poi:m_ledger', label: 'Read the admissions ledger', reach: 1.4 } },
      { t: 'rack', x: 25.0, z: 12.6, r: 0, screen: 'scan', i: { id: 'poi:m_scan', label: 'Read the badge reader', reach: 1.3 } },
      { t: 'lockers', x: 33.6, z: 11.3, r: -90, id: 'lk_pharm', kind: 'pharmacy', i: { id: 'poi:m_pharm', label: 'Open the pharmacy cabinet', reach: 1.2 }, c: ['medkit'] },
      { t: 'drawers', x: 31.2, z: 13.0, r: 180, id: 'morgue', i: { id: 'morgue', label: 'Mortuary drawers', reach: 1.5 }, c: ['card2'] },
      { t: 'sign', x: 29, z: 13.38, r: 180, text: 'WORKSHOP  S', sub: 'RING C  N', y: 2.3 }, { t: 'pipe', x: 24.3, z: 3.8, len: 9.4, r: 0, y: 2.75 },
      { t: 'term', x: 24.15, z: 10.8, r: 90, screen: 'dosim', quiet: true, i: { id: 'read:note_m', label: 'Read the duty note', reach: 1.3 } }, { t: 'cam', x: 33.4, z: 4.0, r: 135, y: 2.8, id: 'cam_med' }
    ],
    lights: [{ x: 29, y: 2.85, z: 6.5, c: 0xe6f2ff, i: 28, d: 11, s: 1, key: 1, ckt: 'lights' }, { x: 29, y: 2.85, z: 11.2, c: 0xd8ecff, i: 14, d: 8, flick: 0.1 }],
    cams: [{ p: [24.5, 2.85, 4.0], t: [30, 0.7, 9.4], fov: 56, zone: [24, 3.5, 34, 9.5] }, { p: [33.6, 2.85, 13.0], t: [27.4, 0.7, 6.5], fov: 56, near: 3.2, zone: [24, 9.5, 34, 13.5] }],
    items: [], npcs: [{ role: 'medic', x: 28.3, z: 11.2, face: 180, pose: 'talk' }]
  }));

  /* ---- 9. bridge ---- */
  add(R('bridge', 'Bridge', 12, -10, 24, 0, 3.4, { grid: 2, sign: 'BRIDGE', mood: 'bridge', fog: 0x0a0c12,
    props: [
      { t: 'window', x: 18, z: -9.88, r: 0, w: 9.0, h: 2.4, y: 0.7, id: 'win_bridge', fwd: true },
      { t: 'console', x: 14.6, z: -7.6, r: 0, screen: 'plot', i: { id: 'poi:b_plot', label: 'Read the navigation plot', reach: 1.5 } },
      { t: 'console', x: 21.4, z: -7.6, r: 0, screen: 'star', i: { id: 'poi:b_star', label: 'Read the star tracker log', reach: 1.5 } },
      { t: 'console', x: 18, z: -5.2, r: 180, screen: 'cams', id: 'camwall', i: { id: 'camwall', label: 'Watch the camera feeds', reach: 1.5 } },
      { t: 'rack', x: 13.0, z: -3.0, r: 90, screen: 'comm', i: { id: 'poi:b_comm', label: 'Read the communications rack', reach: 1.4 } },
      { t: 'safe', x: 23.5, z: -2.0, r: -90, id: 'safe', i: { id: 'safe', label: 'Try the captain\'s safe', reach: 1.1 }, c: ['card3'] },
      { t: 'chair', x: 18, z: -6.2, r: 0 }, { t: 'chair', x: 14.6, z: -6.4, r: 0 }, { t: 'chair', x: 21.4, z: -6.4, r: 0 },
      { t: 'term', x: 12.15, z: -6.0, r: 90, screen: 'log', i: { id: 'read:log_b', label: 'Read the watch log', reach: 1.4 } },
      { t: 'pipe', x: 12.2, z: -0.4, len: 11.6, r: 0, y: 3.1 }, { t: 'sign', x: 18, z: -0.12, r: 180, text: 'RING B  S', sub: 'BLISTER  E', y: 2.5 }, { t: 'cam', x: 13.0, z: -0.8, r: -45, y: 3.2, id: 'cam_bridge' }
    ],
    lights: [{ x: 18, y: 3.2, z: -4.0, c: 0xdfe6ff, i: 34, d: 12, s: 1, key: 1, ckt: 'lights' }, { x: 18, y: 1.6, z: -9.0, c: 0xff6a4a, i: 16, d: 9, win: 1 }, { x: 14.6, y: 1.9, z: -7.0, c: 0x9fb8ff, i: 9, d: 5 }, { x: 21.4, y: 1.9, z: -7.0, c: 0x9fb8ff, i: 9, d: 5 }, { x: 14.0, y: 2.7, z: -1.6, c: 0xcfdcff, i: 10, d: 7, ckt: 'lights' }, { x: 22.0, y: 2.7, z: -1.6, c: 0xcfdcff, i: 10, d: 7, ckt: 'lights' }],      // session 7 (TUNING): the south wall of the bridge was black; cooler, stronger key and two wall washers
    cams: [{ p: [13.0, 3.15, -0.7], t: [18.5, 0.9, -7.0], fov: 54, zone: [12, -10, 24, -3.5] }, { p: [23.4, 3.1, -9.4], t: [16.0, 0.9, -1.0], fov: 56, zone: [12, -3.5, 24, 0] }],
    items: [], npcs: [{ role: 'navapp', x: 20.0, z: -6.4, face: 200, pose: 'talk' }]
  }));

  /* ---- 10. observation blister ---- */
  add(R('blister', 'Observation blister', 24, -8, 30, -2, 3.6, { grid: 2, sign: 'BLISTER', mood: 'blister', fog: 0x060810,
    props: [
      { t: 'window', x: 27, z: -7.88, r: 0, w: 4.8, h: 2.7, y: 0.55, id: 'win_blister', fwd: true }, { t: 'window', x: 29.88, z: -5, r: -90, w: 3.0, h: 2.2, y: 0.8, id: 'win_blister_e' }, { t: 'dome', x: 27, z: -5, r: 0, rad: 3.0 }, { t: 'scope', x: 27, z: -5.4, r: 0, i: { id: 'read:scope', label: 'Look through the telescope', reach: 1.5 } },
      { t: 'bench', x: 25.0, z: -3.0, r: 45 }, { t: 'bench', x: 29.0, z: -3.0, r: -45 },
      { t: 'term', x: 24.15, z: -6.6, r: 90, screen: 'log', i: { id: 'read:log_bl', label: 'Read the watch ledger', reach: 1.4 } },
      { t: 'cam', x: 24.8, z: -2.6, r: 45, y: 3.2, id: 'cam_blister' }
    ],
    lights: [{ x: 27, y: 2.2, z: -5, c: 0x9cb4ff, i: 16, d: 8, s: 1, key: 1, win: 1 }, { x: 27, y: 1.0, z: -2.6, c: 0xff6a4a, i: 6, d: 6, win: 1 }],
    cams: [{ p: [29.4, 2.7, -2.3], t: [26.8, 1.35, -7.0], fov: 64, zone: [24, -8, 30, -2] }],
    items: [{ id: 'sp_chipC', it: 'chipC', x: 25.3, z: -3.2, y: 0.5, hint: 'a data chip on the bench' }], npcs: [{ role: 'comms', x: 28.4, z: -6.4, face: 220, pose: 'stand' }]
  }));

  /* ---- 11. archive ---- */
  add(R('archive', 'Archive', 0, 13.5, 12, 25.5, 3.0, { grid: 2, sign: 'ARCHIVE', mood: 'archive', fog: 0x0d0f0c,
    props: [
      { t: 'stack', x: 3.0, z: 16.5, r: 0, id: 'st1', i: { id: 'poi:a_stacks', label: 'Read the founding papers', reach: 1.5 } }, { t: 'stack', x: 3.0, z: 19.0, r: 0 }, { t: 'stack', x: 3.0, z: 21.5, r: 0 },
      { t: 'stack', x: 8.0, z: 16.5, r: 180 }, { t: 'stack', x: 8.0, z: 19.0, r: 180 }, { t: 'stack', x: 8.0, z: 21.5, r: 180 },
      { t: 'console', x: 5.5, z: 24.4, r: 180, screen: 'index', i: { id: 'poi:a_index', label: 'Read the index terminal', reach: 1.5 } },
      { t: 'desk', x: 10.4, z: 22.6, r: -90, i: { id: 'poi:a_desk', label: 'Search the archivist\'s desk', reach: 1.5 } },
      { t: 'rack', x: 0.9, z: 14.5, r: 90, screen: 'reader', id: 'reader', i: { id: 'reader', label: 'Use the chip reader', reach: 1.4 } },
      { t: 'safe', x: 11.45, z: 15.0, r: -90, id: 'coldstore', kind: 'cold', i: { id: 'coldstore', label: 'Open the cold storage cabinet', reach: 1.3 } },
      { t: 'lockers', x: 0.55, z: 23.6, r: 90, id: 'lk_arch', i: { id: 'locker:lk_arch', label: 'Archive locker', reach: 1.1 }, c: [], stash: true },
      { t: 'sign', x: 6, z: 13.62, r: 0, text: 'ARCHIVE', sub: 'NO FOOD OR LAMPS', y: 2.2 }, { t: 'pipe', x: 0.3, z: 13.8, len: 11.4, r: 0, y: 2.75 }, { t: 'cam', x: 11.3, z: 14.2, r: 135, y: 2.8, id: 'cam_arch' }
    ],
    lights: [{ x: 6, y: 2.85, z: 18, c: 0xcfffd6, i: 12, d: 9, s: 1, key: 1, ckt: 'lights', mood: 1 }, { x: 5.5, y: 1.5, z: 23.8, c: 0x9affb8, i: 5, d: 4 }],
    cams: [{ p: [5.5, 2.9, 14.05], t: [6.0, 0.55, 20.5], fov: 60, zone: [0, 13.5, 12, 19.5] }, { p: [11.3, 2.85, 25.0], t: [5, 0.7, 17.5], fov: 56, zone: [0, 19.5, 12, 25.5] }],
    items: [{ id: 'sp_chipD', it: 'chipD', x: 10.4, z: 22.4, y: 0.82, hint: 'a chip in the desk tray' }], npcs: [{ role: 'archivist', x: 7.2, z: 23.4, face: 160, pose: 'stand' }]
  }));

  /* ---- 12. hydroponics garden ---- */
  add(R('garden', 'Hydroponics garden', 12, 13.5, 24, 25.5, 3.8, { grid: 2, sign: 'GARDEN 2', mood: 'garden', fog: 0x0b100b,
    props: [
      { t: 'rackplant', x: 16.0, z: 16.0, r: 0 }, { t: 'rackplant', x: 20.5, z: 16.0, r: 0 }, { t: 'rackplant', x: 16.0, z: 19.0, r: 0, id: 'bed7', i: { id: 'poi:g_bed', label: 'Examine bed 7', reach: 1.6 }, blight: true }, { t: 'rackplant', x: 20.5, z: 19.0, r: 0 },
      { t: 'rackplant', x: 15.6, z: 22.3, r: 0 }, { t: 'rackplant', x: 20.0, z: 22.3, r: 0 },
      { t: 'pump', x: 13.3, z: 17.4, r: 90, id: 'pump', i: { id: 'repair:pump', label: 'Inspect the seized pump', reach: 1.4 } },
      { t: 'term', x: 22.2, z: 25.38, r: 180, screen: 'nutrient', i: { id: 'poi:g_terminal', label: 'Read the nutrient ledger', reach: 1.3 } },
      { t: 'vent', x: 23.88, z: 17.0, r: -90, kind: 'duct', i: { id: 'poi:g_vent', label: 'Check the duct grille', reach: 1.3 } },
      { t: 'board', x: 13.0, z: 25.4, r: 180, kind: 'shrine', i: { id: 'poi:g_shrine', label: 'Look at the planters\' shrine', reach: 1.5 } },
      { t: 'tank', x: 22.8, z: 14.6, r: 0 }, { t: 'planter', x: 13.6, z: 24.4, r: 90 }, { t: 'lockers', x: 17.8, z: 25.2, r: 180, id: 'lk_garden', i: { id: 'locker:lk_garden', label: 'Tool locker', reach: 1.1 }, c: ['part_gasket'], stash: true },
      { t: 'pipe', x: 12.3, z: 14.2, len: 11.4, r: 0, y: 3.5 }, { t: 'cam', x: 23.3, z: 14.2, r: 135, y: 3.5, id: 'cam_garden' }, { t: 'mist', x: 18, z: 20 }
    ],
    lights: [{ x: 18, y: 3.55, z: 17.5, c: 0xffd9e8, i: 26, d: 10, s: 1, key: 1, ckt: 'pumps', mood: 1 }, { x: 18, y: 3.55, z: 22.5, c: 0xffc8e0, i: 18, d: 9, ckt: 'pumps' }, { x: 22.5, y: 1.5, z: 20, c: 0xff9ac8, i: 5, d: 5 }],
    cams: [{ p: [12.6, 3.5, 14.0], t: [18.5, 0.8, 19.5], fov: 56, zone: [12, 13.5, 24, 18.0] }, { p: [23.4, 3.4, 25.0], t: [16, 0.9, 19], fov: 56, zone: [12, 18.0, 24, 25.5] }],
    items: [{ id: 'sp_fuse_g', it: 'fuse', x: 17.8, z: 24.2, y: 0.12, hint: 'a fuse in the planting trays' }, { id: 'sp_cell_g', it: 'cells', n: 1, x: 14.5, z: 24.0, y: 0.1, hint: 'a lamp cell on the floor' }]
  }));

  /* ---- 13. engineering workshop ---- */
  add(R('workshop', 'Engineering workshop', 24, 13.5, 34, 23.5, 3.4, { grid: 2, sign: 'WORKSHOP', mood: 'shop', fog: 0x0d0d0f,
    props: [
      { t: 'bench_w', x: 27.2, z: 16.4, r: 0, id: 'wb1' }, { t: 'bench_w', x: 30.8, z: 16.4, r: 0, id: 'wb2' }, { t: 'lathe', x: 30.6, z: 22.2, r: 180 },
      { t: 'crate', x: 25.6, z: 22.4, r: 5, id: 'cr_ws1', kind: 'parts', i: { id: 'locker:cr_ws1', label: 'Parts crate K-7', reach: 1.2 }, c: ['part_coupling'], label: 'K-7' },
      { t: 'crate', x: 26.8, z: 22.7, r: -8, id: 'cr_ws2', kind: 'parts', i: { id: 'locker:cr_ws2', label: 'Parts crate V-2', reach: 1.2 }, c: ['part_valve'], label: 'V-2' },
      { t: 'crate', x: 28.0, z: 22.3, r: 3, id: 'cr_ws3', kind: 'parts', i: { id: 'locker:cr_ws3', label: 'Parts crate G-9', reach: 1.2 }, c: ['part_seal'], label: 'G-9' },
      { t: 'lockers', x: 24.55, z: 20.2, r: 90, id: 'lk_tools', kind: 'tools', i: { id: 'locker:lk_tools', label: 'Tool cabinet', reach: 1.1 }, c: ['torch'], need: 'card2' },
      { t: 'dock', x: 33.55, z: 16.0, r: -90, i: { id: 'dock', label: 'Charge the stun rod', reach: 1.2 } },
      { t: 'term', x: 33.85, z: 19.8, r: -90, screen: 'orders', i: { id: 'read:orders', label: 'Read the work orders', reach: 1.3 } },
      { t: 'screen', x: 29, z: 13.62, r: 0, big: true, kind: 'sciwall', i: { id: 'sciwall', label: 'Study the science wall', reach: 2.0 } },
      { t: 'lockers', x: 33.55, z: 21.4, r: -90, id: 'lk_ws', i: { id: 'locker:lk_ws', label: 'Workshop locker', reach: 1.1 }, c: [], stash: true },
      { t: 'pipe', x: 24.3, z: 13.9, len: 9.4, r: 0, y: 3.1 }, { t: 'cam', x: 24.4, z: 14.0, r: 45, y: 3.2, id: 'cam_ws' }
    ],
    lights: [{ x: 29, y: 3.2, z: 17.5, c: 0xffd0a0, i: 26, d: 10, s: 1, key: 1, ckt: 'lights' }, { x: 29, y: 3.2, z: 21.5, c: amber, i: 14, d: 8, flick: 0.2 }, { x: 29, y: 1.6, z: 14.1, c: 0x9fd0ff, i: 6, d: 5 }],
    cams: [{ p: [25.3, 3.0, 14.9], t: [30.5, 0.8, 19.5], fov: 58, zone: [24, 13.5, 34, 18.5] }, { p: [33.5, 3.2, 23.0], t: [26.5, 0.9, 16.5], fov: 56, zone: [24, 18.5, 34, 23.5] }],
    items: [{ id: 'sp_fuse_w', it: 'fuse', x: 27.2, z: 16.5, y: 0.96, hint: 'a fuse on the bench' }, { id: 'sp_relay', it: 'part_relay', x: 30.8, z: 16.5, y: 0.96, hint: 'a relay unit on the bench' }],
    npcs: [{ role: 'engineer', x: 31.8, z: 19.4, face: 250, pose: 'stand' }]
  }));

  /* ---- 14. reactor hall ---- */
  add(R('reactor', 'Reactor hall', 34, 13.5, 48, 27, 6.5, { grid: 0, sign: 'REACTOR', mood: 'reactor', hazard: 'rad', fog: 0x0e0b0a,
    props: [
      { t: 'reactor', x: 41, z: 19.5, r: 0, id: 'core' },
      { t: 'coupling', x: 36.2, z: 22.6, r: 0, id: 'cpl_a', i: { id: 'tester:cpl_a', label: 'Coolant coupling A', reach: 1.3 } },
      { t: 'coupling', x: 45.8, z: 22.6, r: 0, id: 'cpl_b', i: { id: 'tester:cpl_b', label: 'Coolant coupling B', reach: 1.3 } },
      { t: 'coupling', x: 41, z: 25.6, r: 0, id: 'cpl_c', i: { id: 'tester:cpl_c', label: 'Coolant coupling C', reach: 1.3 } },
      { t: 'console', x: 37.0, z: 15.4, r: 0, screen: 'reactor', i: { id: 'poi:x_console', label: 'Read the reactor console', reach: 1.5 } },
      { t: 'rack', x: 45.6, z: 14.4, r: 0, screen: 'breakers', i: { id: 'poi:x_panel', label: 'Inspect the power distribution panel', reach: 1.4 } },
      { t: 'lockers', x: 47.4, z: 17.8, r: -90, id: 'lk_x', i: { id: 'poi:x_locker', label: 'Open the technicians\' locker', reach: 1.1 }, c: ['cells'], kind: 'tech' },
      { t: 'decal', x: 36.4, z: 25.0, r: 0, kind: 'seep', i: { id: 'poi:x_leak', label: 'Look at the coolant seep', reach: 1.3 } },
      { t: 'shield', x: 37.2, z: 20.6, r: 90 }, { t: 'shield', x: 37.2, z: 18.6, r: 90 }, { t: 'shield', x: 44.8, z: 20.6, r: -90 }, { t: 'shield', x: 44.8, z: 18.6, r: -90 },
      { t: 'tank', x: 46.6, z: 25.7, r: 0 }, { t: 'pipe', x: 34.3, z: 14.4, len: 13.4, r: 0, y: 5.6 }, { t: 'pipe', x: 34.3, z: 26.4, len: 13.4, r: 0, y: 5.2 }, { t: 'cam', x: 47.0, z: 14.0, r: 135, y: 6.1, id: 'cam_x' },
      { t: 'beacon', x: 35.0, z: 13.62, r: 0, y: 4.4 }, { t: 'beacon', x: 47.0, z: 13.62, r: 0, y: 4.4 }, { t: 'beacon', x: 41, z: 26.88, r: 180, y: 4.4 }, { t: 'sign', x: 41, z: 13.62, r: 0, text: 'REACTOR HALL', sub: 'RADIATION AREA', y: 3.6, big: true }
    ],
    lights: [{ x: 41, y: 6.0, z: 17, c: 0xffc08a, i: 70, d: 18, s: 1, key: 1, ckt: 'cool' }, { x: 41, y: 2.2, z: 19.5, c: 0xff7a3a, i: 24, d: 11, self: 1 }, { x: 37, y: 4.0, z: 24, c: 0x9fb8ff, i: 14, d: 10 }, { x: 41, y: 5.2, z: 20.5, c: 0xb8c8ff, i: 30, d: 22 }, { x: 44, y: 3.0, z: 16.5, c: 0xffd0a8, i: 12, d: 12 }, { x: 35.0, y: 4.4, z: 14.4, c: 0xff3a22, i: 14, d: 10, self: 1, em: 1, win: 1 }, { x: 47.0, y: 4.4, z: 14.4, c: 0xff3a22, i: 14, d: 10, self: 1, em: 1, win: 1 }, { x: 41, y: 4.4, z: 26.4, c: 0xff3a22, i: 12, d: 9, self: 1, em: 1, win: 1 }],
    cams: [{ p: [34.6, 4.8, 14.0], t: [42, 1.4, 21.5], fov: 54, zone: [34, 13.5, 41, 22.5] }, { p: [47.4, 4.8, 14.0], t: [40, 1.4, 21.0], fov: 54, zone: [41, 13.5, 48, 22.5] }, { p: [41, 4.1, 26.8], t: [41, 0.7, 22.4], fov: 60, zone: [34, 22.5, 48, 27] }],
    items: []
  }));

  /* ---- 15. the air-locks ---- */
  add(R('airlock', 'Air-lock', 38, 27, 44, 33, 3.0, { grid: 0, sign: 'LOCK 3', mood: 'lock', fog: 0x0a0c10,
    props: [
      { t: 'panel', x: 42.8, z: 32.86, r: 180, kind: 'airlock', i: { id: 'airlock', label: 'Use the air-lock controls', reach: 1.4 } },
      { t: 'suitlocker', x: 43.6, z: 28.4, r: -90, id: 'lk_suit', i: { id: 'locker:lk_suit', label: 'Suit locker', reach: 1.2 }, c: ['suit'] },
      { t: 'bench', x: 38.6, z: 31.9, r: 90 }, { t: 'sign', x: 41, z: 27.14, r: 180, text: 'PRESSURE LOCK 3', sub: 'CHECK BEFORE CYCLE', y: 2.3 },
      { t: 'cam', x: 43.4, z: 27.5, r: 135, y: 2.8, id: 'cam_lock' }, { t: 'pipe', x: 38.3, z: 32.7, len: 5.4, r: 0, y: 2.6 }, { t: 'term', x: 43.85, z: 31.2, r: -90, screen: 'lock', i: { id: 'tester:port', label: 'Pressure test port', reach: 1.2 } }
    ],
    lights: [{ x: 41, y: 2.8, z: 30, c: 0xffe6c0, i: 14, d: 8, s: 1, key: 1 }, { x: 41, y: 1.0, z: 32.5, c: red, i: 4, d: 4 }],
    cams: [{ p: [38.6, 2.8, 27.6], t: [42, 0.9, 31.5], fov: 58, zone: [38, 27, 44, 33] }],
    items: []
  }));

  /* ---- 16. Section 9 (sealed) ---- */
  add(R('sealed', 'Section 9 (sealed)', 36, 33, 48, 45, 3.6, { grid: 3, sign: 'SEC 9', mood: 'sealed', hazard: 'vacuum', fog: 0x070a0e,
    props: [
      { t: 'cage', x: 42, z: 41.4, r: 0, id: 'chamber', i: { id: 'poi:s_core', label: 'Examine the chamber', reach: 2.2 } },
      { t: 'bunk', x: 37.6, z: 36.0, r: 90, id: 'sbunk', i: { id: 'poi:s_bunk', label: 'Search the bunk and supplies', reach: 1.5 } },
      { t: 'scratch', x: 47.88, z: 39.0, r: -90, id: 'swall', i: { id: 'poi:s_wall', label: 'Read the scratch marks', reach: 1.5 }, w: 3 },
      { t: 'radio', x: 46.6, z: 36.0, r: -90, id: 'radio', i: { id: 'read:radio', label: 'Touch the radio rack', reach: 1.3 } },
      { t: 'crates', x: 45.4, z: 43.6, r: 15 }, { t: 'crates', x: 37.4, z: 43.4, r: -12 }, { t: 'rack', x: 36.9, z: 40.0, r: 90, screen: 'cold' }, { t: 'rack', x: 36.9, z: 41.4, r: 90, screen: 'cold' },
      { t: 'pipe', x: 36.3, z: 33.4, len: 11.4, r: 0, y: 3.3 }, { t: 'cam', x: 47.2, z: 33.8, r: 135, y: 3.3, id: 'cam_sealed' }, { t: 'cable', x: 40, z: 38, len: 5, r: 0 }
    ],
    lights: [{ x: 42, y: 3.4, z: 36, c: 0xb0c8ff, i: 10, d: 10, s: 1, key: 1, ckt: 'lights' }, { x: 42, y: 1.8, z: 41, c: 0xff7a5a, i: 6, d: 6 }],
    cams: [{ p: [36.6, 3.2, 33.6], t: [43, 0.9, 40], fov: 56, zone: [36, 33, 48, 39.5] }, { p: [47.4, 3.2, 44.4], t: [40, 0.9, 36.5], fov: 56, zone: [36, 39.5, 48, 45] }],
    items: [{ id: 'sp_keycode', it: 'chipE', x: 37.9, z: 36.4, y: 0.85, hint: 'a chip under the blanket' }]
  }));

  /* ---------- doors ---------- */
  // axis 'v': the wall runs along z at x = c, gap spans z; 'h': wall runs along x at z = c. lock: {card}|{code}|{power}|{torch}|{act} ; state: open|closed|locked|jammed
  const Dr = (id, a, b, axis, c, o, w, state, lock) => ({ id, a, b, axis, x: axis === 'v' ? c : o, z: axis === 'v' ? o : c, w: w || 1.5, state: state || 'open', lock: lock || null });
  L.DOORS = [
    Dr('d_cryo', 'cryo', 'ringA', 'v', 0, 1.75, 1.6, 'closed', { lever: 1 }),
    Dr('d_AB', 'ringA', 'ringB', 'v', 12, 1.75, 1.8, 'open'),
    Dr('d_BC', 'ringB', 'ringC', 'v', 24, 1.75, 1.8, 'open'),
    Dr('d_Ccouncil', 'ringC', 'council', 'v', 36, 1.75, 2.0, 'open'),
    Dr('d_Aquarters', 'ringA', 'quarters', 'h', 3.5, 6, 1.5, 'closed', { card: 1 }),
    Dr('d_Bgalley', 'ringB', 'galley', 'h', 3.5, 18, 1.8, 'open'),
    Dr('d_Cmed', 'ringC', 'medbay', 'h', 3.5, 29, 1.6, 'open'),
    Dr('d_Bbridge', 'ringB', 'bridge', 'h', 0, 18, 1.6, 'closed', { card: 2, power: 'doors' }),
    Dr('d_bridge_bl', 'bridge', 'blister', 'v', 24, -5, 1.4, 'open'),
    Dr('d_q_arch', 'quarters', 'archive', 'h', 13.5, 6, 1.4, 'locked', { code: 'archive' }),
    Dr('d_g_gal', 'galley', 'garden', 'h', 13.5, 18, 1.6, 'open'),
    Dr('d_arch_g', 'archive', 'garden', 'v', 12, 19.5, 1.4, 'jammed', { torch: 1 }),
    Dr('d_med_ws', 'medbay', 'workshop', 'h', 13.5, 29, 1.6, 'closed', { card: 2 }),
    Dr('d_g_ws', 'garden', 'workshop', 'v', 24, 18.5, 1.4, 'jammed', { torch: 1 }),
    Dr('d_ws_x', 'workshop', 'reactor', 'v', 34, 18.5, 1.8, 'closed', { card: 3 }),
    Dr('d_x_lock', 'reactor', 'airlock', 'h', 27, 41, 1.6, 'closed', { card: 3 }),
    Dr('d_lock_sealed', 'airlock', 'sealed', 'h', 33, 41, 1.6, 'closed', { lockOuter: 1 })
  ];
  L.DOOR_BY_ID = {}; for (const d of L.DOORS) L.DOOR_BY_ID[d.id] = d;

  /* who is where on the ring, for the Council cutaway and the lockdown motion */
  L.SECTIONS = {
    ring: { name: 'Ring corridors', rooms: ['ringA', 'ringB', 'ringC'], dept: 'sec' }, quarters: { name: 'Quarters and galley', rooms: ['quarters', 'galley'], dept: 'edu' },
    medbay: { name: 'Medbay', rooms: ['medbay'], dept: 'med' }, garden: { name: 'Hydroponics', rooms: ['garden'], dept: 'agro' }, archive: { name: 'Archive', rooms: ['archive'], dept: 'arc' },
    bridge: { name: 'Bridge', rooms: ['bridge', 'blister'], dept: 'nav' }, reactor: { name: 'Reactor and workshop', rooms: ['workshop', 'reactor'], dept: 'eng' }, sealed: { name: 'Section 9', rooms: ['airlock', 'sealed'], dept: 'sec' }
  };

  // <EXTRA_CAMS> generated by tools/camfix.js: lenses that cover the floor spots no authored lens keeps the whole body in the picture for. Do not edit by hand.
  L.EXTRA_CAMS = {
  cryo: [{ p: [-0.45,2.95,-0.55], t: [-5,0.9,4.5], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  ringA: [{ p: [11.55,2.35,0.45], t: [3,0.9,1.75], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  ringB: [{ p: [23.45,2.35,3.05], t: [15,0.9,1.75], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  ringC: [{ p: [35.45,2.35,3.05], t: [27,0.9,1.75], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  council: [{ p: [40.45,3.4,-3.8], t: [42,0.9,-1.25], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }, { p: [36.45,3.4,7.3], t: [45,0.9,-1.25], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  quarters: [{ p: [11.55,2.35,3.95], t: [3,0.9,11], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  galley: [{ p: [12.45,2.55,3.95], t: [21,0.9,11], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  medbay: [{ p: [33.45,2.55,13.05], t: [31.5,0.9,11], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  bridge: [{ p: [23.45,2.95,-9.55], t: [21,0.9,-7.5], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  blister: [{ p: [24.45,3.15,-7.55], t: [27,0.9,-3.5], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  archive: [{ p: [0.45,2.55,25.05], t: [9,0.9,19.5], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  workshop: [{ p: [33.45,2.95,23.05], t: [31.5,0.9,21], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  airlock: [{ p: [43.45,2.55,32.55], t: [41,0.9,28.5], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }],
  sealed: [{ p: [36.45,3.15,33.45], t: [39,0.9,36], fov: 62, near: 0.5, zone: [0, 0, 0, 0], auto: true }]
  };
  for (const id in L.EXTRA_CAMS) for (const c of L.EXTRA_CAMS[id]) if (!L.ROOMS[id].cams.some((q) => q.auto && q.p[0] === c.p[0] && q.p[2] === c.p[2])) L.ROOMS[id].cams.push(Object.assign({}, c));
  // </EXTRA_CAMS>

  L.ROOM_IDS = Object.keys(L.ROOMS);
  L.START = { x: -6.2, z: -0.4, face: 58 };                // beside the open pod. Round 14 (review13 #7): it was 180 (the north wall and a sign, 2.5 m away); 58 degrees looks along the bay at the lit console, the lever and the way out. Undo: 180.
  L.SEAT = { x: 39.2, z: 1.75, face: 90 };                 // before the chair, council chamber
  /* the crew item catalogue (inventory, 8 slots) */
  L.ITEMS = {
    lamp: { name: 'Lamp', tip: 'A hand lamp with a spot beam. Cells last four minutes each.', slot: 0 },
    cells: { name: 'Lamp cells', tip: 'Each cell gives about four minutes of light.', stack: 4 }, rod: { name: 'Stun rod', tip: 'Stuns what is in front of you. Three charges; charge it at the workshop dock.' },
    card1: { name: 'Pass, level 1', tip: 'Quarters, galley, security cabinet.' }, card2: { name: 'Pass, level 2', tip: 'Bridge, workshop, tool cabinet.' }, card3: { name: 'Pass, level 3', tip: 'Reactor hall and the air-lock.' },
    fuse: { name: 'Fuse', tip: 'A 40 amp fuse. The panel in Ring B takes up to five.', stack: 5 }, torch: { name: 'Cutting torch', tip: 'Cuts a jammed door. Each cut uses a quarter of the gas.' }, tester: { name: 'Pressure tester', tip: 'Reads the pressure at a coupling, port or door.' },
    chipA: { name: 'Data chip A', tip: 'A chip from the quarters. Fits the archive reader.', chip: 1 }, chipB: { name: 'Data chip B', tip: 'A chip from the galley.', chip: 1 }, chipC: { name: 'Data chip C', tip: 'A chip from the blister.', chip: 1 }, chipD: { name: 'Data chip D', tip: 'A chip from the archive desk.', chip: 1 }, chipE: { name: 'Data chip E', tip: 'A chip from Section 9.', chip: 1 },
    part_coupling: { name: 'Coupling K-7', tip: 'A coolant coupling, part K-7.' }, part_valve: { name: 'Valve V-2', tip: 'A coolant valve, part V-2.' }, part_seal: { name: 'Pump seal G-9', tip: 'A pump seal, part G-9.' }, part_gasket: { name: 'Gasket R-3', tip: 'A gasket, part R-3.' }, part_relay: { name: 'Relay unit', tip: 'A spare 40 amp relay unit.' },
    medkit: { name: 'Medical kit', tip: 'Heals you and steadies your nerves. One use.', stack: 2 }, suit: { name: 'Pressure suit', tip: 'Air for three minutes in vacuum. Refill at the air-lock.' }
  };
  L.SLOTS = 10;       // TUNING (session 15): was 8; act 3 was a chore of leaving things in lockers. Spent passes and chips also leave by themselves (world.js dropSpent).

  /* Does this lens see the whole body standing at (x, z)? Pure geometry, shared by the rules (which camera to cut to), tools/camcover.js and the page. The look-at target leans toward the body
     the way scene.js frames it (kf). Returns the smallest margin, in picture units (NDC, 1 = the full half width), over the feet, hip, head and both shoulders: above 0 the body is inside the
     picture (less the margin for the bars, MODEL: the vitals and the inventory strip), 0 or under it is cropped, and -1 means a point is nearer than the near plane or behind the lens.
     Aspect `asp` is the picture's width over its height (TUNING: 1.55, a narrow laptop window; wider pictures only gain room at the sides). */
  L.CAM_ASPECT = 1.55;
  L.camMargin = (cam, x, z, asp, o) => {
    o = o || {}; asp = asp || L.CAM_ASPECT; const P = cam.p, tg = cam.t, near = cam.near || 0.06;
    const dist = Math.hypot(tg[0] - x, tg[1] - 1.0, tg[2] - z), kf = Math.min(0.2, Math.max(0.1, 0.1 + dist * 0.006));
    const dx = tg[0] + (x - tg[0]) * kf - P[0], dy = tg[1] + (1.0 - tg[1]) * kf - P[1], dz = tg[2] + (z - tg[2]) * kf - P[2], fl = Math.hypot(dx, dy, dz) || 1, f = [dx / fl, dy / fl, dz / fl];
    let rx = -f[2], rz = f[0]; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;                    // right = forward x up (three.js lookAt), horizontal
    const U = [-rz * f[1], rz * f[0] - rx * f[2], rx * f[1]];                                             // up = right x forward
    const th = Math.tan(cam.fov * Math.PI / 360), pts = [[0, 0.04], [0, 0.9], [0, 1.78], [0.27, 1.45], [-0.27, 1.45]];
    let worst = 9;
    for (const q of pts) {
      const vx = x + rx * q[0] - P[0], vy = q[1] - P[1], vz = z + rz * q[0] - P[2], depth = vx * f[0] + vy * f[1] + vz * f[2];
      if (depth < near + (o.pad == null ? 0.15 : o.pad)) return -1;
      const nx = (vx * rx + vz * rz) / (depth * th * asp), ny = (vx * U[0] + vy * U[1] + vz * U[2]) / (depth * th);
      worst = Math.min(worst, 0.9 - Math.abs(nx), 0.93 - ny, ny + 0.84);
    }
    return worst;
  };

  root.PassageLayout = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
