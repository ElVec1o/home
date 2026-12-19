/* PROXIMA I: EXODUS. The real Earth as a hex board. DOM-free (runs in Node and in the page).
   Geometry: 120 x 69 pointy-top hexes, odd rows shifted right, columns wrap round the globe. Terrain comes from mapdata.js, which is
   baked from the NASA Blue Marble photo (tools/bake_map.py). Blocs, cities and resource fields are real places (SOURCE: geography);
   profile numbers of the blocs are MODEL or TUNING and are labelled where they are used. */
(function (root) {
  'use strict';
  const MD = root.ExodusMapData || (typeof require !== 'undefined' ? require('./mapdata.js') : null);
  const W = MD.W, H = MD.H, N = W * H;
  const SQ3 = Math.sqrt(3), ROWP = 0.8660254;     // row pitch in units of the column pitch (regular hexes)
  const TOTAL_H = 68 * ROWP + 2 / SQ3;            // map height in column pitches; map width is W
  const T = { SEA: 0, PLAINS: 1, FOREST: 2, DESERT: 3, MOUNTAIN: 4, ICE: 5, TUNDRA: 6 };
  const TNAME = ['Sea', 'Plains', 'Forest', 'Desert', 'Mountain', 'Ice', 'Tundra'];
  const TCOST = [1, 1, 1.1, 1.2, 1.7, 2.2, 1.3];  // TUNING: relative cost for territory growth (not for unit movement)

  /* ---------- geometry ---------- */
  const id = (q, r) => r * W + (((q % W) + W) % W);
  const qr = (i) => [i % W, (i / W) | 0];
  const EVEN = [[1, 0], [-1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]], ODD = [[1, 0], [-1, 0], [1, -1], [0, -1], [1, 1], [0, 1]];
  const NB = new Array(N);
  for (let i = 0; i < N; i++) {
    const q = i % W, r = (i / W) | 0, o = (r & 1) ? ODD : EVEN, a = [];
    for (const [dq, dr] of o) { const rr = r + dr; if (rr < 0 || rr >= H) continue; a.push(id(q + dq, rr)); }
    NB[i] = a;
  }
  const neighbors = (i) => NB[i];
  function cube(i) { const q = i % W, r = (i / W) | 0, x = q - (r - (r & 1)) / 2; return [x, -x - r, r]; }
  function dist(a, b) {                              // hex distance, with wrap round the globe (v0.84: unrolled, no allocation; same result)
    const qa = a % W, ra = (a / W) | 0, qb = b % W, rb = (b / W) | 0;
    const x1 = qa - (ra - (ra & 1)) / 2, x0 = qb - (rb - (rb & 1)) / 2, dz = Math.abs(ra - rb), s1 = -x1 - ra;
    let best = 1e9;
    for (let k = -1; k <= 1; k++) {
      const x2 = x0 + k * W, d = Math.max(Math.abs(x1 - x2), dz, Math.abs(s1 - (-x2 - rb)));
      if (d < best) best = d;
    }
    return best;
  }
  // map plane: centre of a hex in column pitches (x to the right, y down)
  const cx = (i) => ((i % W) + 0.5 + 0.5 * (((i / W) | 0) & 1));
  const cy = (i) => 1 / SQ3 + ((i / W) | 0) * ROWP;
  function lat(i) { return 90 - (cy(i) / TOTAL_H) * 180; }
  function lon(i) { let l = -180 + (cx(i) / W) * 360; if (l >= 180) l -= 360; return l; }
  function fromLL(la, lo) {                          // nearest hex to a point on the globe
    const y = (90 - la) / 180 * TOTAL_H, r0 = Math.round((y - 1 / SQ3) / ROWP);
    let best = 0, bd = 1e9;
    for (let r = Math.max(0, r0 - 1); r <= Math.min(H - 1, r0 + 1); r++) {
      const x = ((lo + 180) / 360) * W, q0 = Math.round(x - 0.5 - 0.5 * (r & 1));
      for (let q = q0 - 1; q <= q0 + 1; q++) {
        const i = id(q, r); let dx = Math.abs(cx(i) - x); dx = Math.min(dx, W - dx);
        const d = dx * dx + (cy(i) - y) * (cy(i) - y);
        if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  }
  function gc(la1, lo1, la2, lo2) {                  // great-circle distance in km
    const p = Math.PI / 180, a = Math.sin((la2 - la1) * p / 2) ** 2 + Math.cos(la1 * p) * Math.cos(la2 * p) * Math.sin((lo2 - lo1) * p / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function hexRing(c, rad) {                         // all hexes within distance rad
    const seen = new Set([c]); let front = [c];
    for (let k = 0; k < rad; k++) { const nx = []; for (const h of front) for (const n of NB[h]) if (!seen.has(n)) { seen.add(n); nx.push(n); } front = nx; }
    return [...seen];
  }

  /* ---------- terrain ---------- */
  const terrain = new Uint8Array(N);
  for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) terrain[r * W + q] = MD.rows[r].charCodeAt(q) - 48;
  const isLand = (i) => terrain[i] !== T.SEA;

  /* ---------- the 24 blocs ----------
     SOURCE: capital and region. MODEL: pop (millions, rounded, order of magnitude of the 2020s). TUNING: ind/kno/mat 0..10, stab, trust, weight, exp.
     lean/lean2: leading factions (stayers, leavers, lotterists, meritists, corporates, faith). anchors: extra points where the bloc's land starts. */
  const B = (id, name, cap, la, lo, pop, ind, kno, mat, stab, trust, lean, lean2, exp, wt, extra) => Object.assign({ id, name, cap, lat: la, lon: lo, pop, ind, kno, mat, stab, trust, lean, lean2, exp, wt }, extra || {});
  const BLOCS = [
    B('usa', 'United States', 'Washington', 38.9, -77, 340, 9, 9, 6, 58, 30, 'corporates', 'stayers', 1.0, 1.1, { anchors: [[64, -150], [21, -157], [34, -118], [47, -122], [30, -95]] }),
    B('can', 'Canada', 'Ottawa', 45.4, -75.7, 40, 6, 7, 8, 68, 40, 'stayers', 'lotterists', 0.8, 1.0, { anchors: [[62, -114], [53, -100]] }),
    B('mex', 'Mexico and Central America', 'Mexico City', 19.4, -99.1, 190, 5, 3, 5, 46, 34, 'faith', 'lotterists', 1.2, 1.0, { anchors: [[9, -80], [21, -80]] }),
    B('and', 'Andean States', 'Lima', -12, -77, 130, 3, 2, 7, 45, 30, 'lotterists', 'faith', 0.9, 1.0, { anchors: [[4.7, -74], [10.5, -67], [-16.5, -68]] }),
    B('bra', 'Brazil', 'Brasilia', -15.8, -47.9, 215, 5, 4, 8, 50, 36, 'faith', 'leavers', 1.0, 1.1),
    B('scn', 'Southern Cone', 'Buenos Aires', -34.6, -58.4, 75, 4, 4, 6, 54, 38, 'lotterists', 'stayers', 0.8, 1.0, { anchors: [[-33.4, -70.7], [-53, -71]] }),
    B('weu', 'Western Europe', 'Paris', 48.9, 2.35, 420, 8, 9, 3, 68, 44, 'lotterists', 'stayers', 0.9, 1.0, { anchors: [[40.4, -3.7], [41.9, 12.5], [51.5, -0.1], [53.3, -6.3]] }),
    B('nor', 'Nordic States', 'Stockholm', 59.3, 18.1, 28, 7, 8, 5, 74, 46, 'meritists', 'stayers', 0.7, 0.9, { anchors: [[64, -20], [72, -40], [62, 8]] }),
    B('eeu', 'Eastern Europe', 'Warsaw', 52.2, 21, 120, 6, 5, 4, 52, 32, 'stayers', 'faith', 1.0, 1.0, { anchors: [[50.5, 30.5], [44.4, 26.1]] }),
    B('rus', 'Russia', 'Moscow', 55.75, 37.6, 145, 6, 6, 9, 46, 22, 'stayers', 'meritists', 0.9, 1.35, { anchors: [[56, 61], [55, 83], [62, 130], [43, 132], [69, 33], [67, 70]] }),
    B('tcs', 'Turkey and Caucasus', 'Ankara', 39.9, 32.9, 100, 5, 4, 5, 48, 30, 'faith', 'corporates', 1.0, 1.0, { anchors: [[41.7, 44.8], [40.4, 49.9]] }),
    B('mea', 'Middle East and Gulf', 'Riyadh', 24.7, 46.7, 300, 6, 4, 8, 40, 24, 'faith', 'corporates', 1.2, 1.2, { anchors: [[35.7, 51.4], [30, 31.2], [33.3, 44.4], [25.2, 55.3]] }),
    B('nafr', 'North Africa', 'Algiers', 36.7, 3.1, 190, 3, 2, 4, 42, 28, 'faith', 'lotterists', 1.1, 1.0, { anchors: [[33.6, -7.6], [32.9, 13.2], [15.5, 32.5]] }),
    B('waf', 'West Africa', 'Lagos', 6.5, 3.4, 450, 2, 1, 5, 38, 34, 'lotterists', 'faith', 1.2, 1.0, { anchors: [[14.7, -17.4], [12, 8.5]] }),
    B('caf', 'Central Africa', 'Kinshasa', -4.3, 15.3, 300, 2, 1, 8, 36, 32, 'faith', 'lotterists', 1.1, 1.0, { anchors: [[-8.8, 13.2], [0.5, 25.2]] }),
    B('eaf', 'East Africa', 'Nairobi', -1.3, 36.8, 480, 2, 1, 4, 40, 34, 'lotterists', 'leavers', 1.2, 1.0, { anchors: [[9, 38.7], [-6.8, 39.3], [-18.9, 47.5]] }),
    B('saf', 'Southern Africa', 'Johannesburg', -26.2, 28, 130, 4, 3, 8, 48, 34, 'lotterists', 'corporates', 0.9, 1.0, { anchors: [[-33.9, 18.4], [-17.8, 31], [-22.6, 17.1]] }),
    B('ind', 'India and South Asia', 'Delhi', 28.6, 77.2, 1900, 6, 7, 3, 55, 38, 'meritists', 'faith', 1.1, 1.0, { anchors: [[19.1, 72.9], [13, 77.6], [22.6, 88.4], [24.9, 67]] }),
    B('cas', 'Central Asia', 'Tashkent', 41.3, 69.2, 90, 3, 3, 7, 44, 26, 'faith', 'stayers', 0.9, 1.0, { anchors: [[51.2, 71.4], [47.9, 106.9], [34.5, 69.2], [37.9, 58.4]] }),
    B('sea', 'South-East Asia', 'Bangkok', 13.8, 100.5, 460, 5, 4, 5, 50, 34, 'corporates', 'faith', 1.3, 1.0, { anchors: [[21, 105.8], [14.6, 121], [3.1, 101.7], [16.8, 96.2]] }),
    B('idn', 'Indonesia and Archipelago', 'Jakarta', -6.2, 106.8, 300, 4, 3, 6, 52, 36, 'faith', 'corporates', 1.3, 1.0, { anchors: [[3.6, 98.7], [-5.1, 119.4], [-2.5, 140.7], [-9.4, 147.2]] }),
    B('chn', 'China', 'Beijing', 39.9, 116.4, 1400, 10, 8, 5, 62, 32, 'leavers', 'meritists', 1.0, 1.2, { anchors: [[43.8, 87.6], [29.7, 91.1], [23.1, 113.3], [45.8, 126.6], [25, 102.7]] }),
    B('jpk', 'Japan and Koreas', 'Tokyo', 35.7, 139.7, 200, 8, 9, 1, 66, 40, 'meritists', 'leavers', 1.2, 1.0, { anchors: [[37.6, 127], [43.1, 141.35], [33.6, 130.4]] }),
    B('aus', 'Australia and Pacific', 'Canberra', -35.3, 149.1, 40, 5, 6, 9, 68, 42, 'stayers', 'lotterists', 0.7, 1.1, { anchors: [[-32, 115.9], [-12.5, 130.8], [-36.85, 174.8], [-23.7, 133.9], [-27.5, 153]] })
  ];
  const NB_BLOCS = BLOCS.length;
  BLOCS.forEach((b, i) => { b.i = i; b.hue = Math.round((i * 137.5) % 360); });

  /* ---------- about 150 real cities: name, lat, lon, class (4 world city, 3 large, 2 city, 1 site). SOURCE: geography; classes MODEL. ---------- */
  const CITY_TEXT = `Washington,38.9,-77,4;New York,40.7,-74,4;Los Angeles,34,-118.2,4;Chicago,41.9,-87.6,3;Houston,29.8,-95.4,3;Seattle,47.6,-122.3,2;Denver,39.7,-105,2;Atlanta,33.7,-84.4,3;Miami,25.8,-80.2,3;San Francisco,37.8,-122.4,3;Boston,42.4,-71.1,2;Phoenix,33.4,-112,2;Anchorage,61.2,-149.9,1;Honolulu,21.3,-157.9,1;New Orleans,30,-90,2;Minneapolis,45,-93.3,2;Cape Canaveral,28.5,-80.6,1;
Ottawa,45.4,-75.7,3;Toronto,43.7,-79.4,3;Vancouver,49.3,-123.1,2;Montreal,45.5,-73.6,2;Calgary,51,-114,2;Winnipeg,49.9,-97.1,1;Yellowknife,62.5,-114.4,1;Halifax,44.6,-63.6,1;
Mexico City,19.4,-99.1,4;Guadalajara,20.7,-103.3,2;Monterrey,25.7,-100.3,2;Guatemala City,14.6,-90.5,2;Panama City,9,-79.5,2;Havana,23.1,-82.4,2;San Jose,9.9,-84.1,1;Santo Domingo,18.5,-69.9,2;
Lima,-12,-77,3;Bogota,4.7,-74.1,3;Quito,-0.2,-78.5,2;Caracas,10.5,-66.9,3;La Paz,-16.5,-68.1,2;
Brasilia,-15.8,-47.9,3;Sao Paulo,-23.5,-46.6,4;Rio de Janeiro,-22.9,-43.2,3;Manaus,-3.1,-60,2;Recife,-8.1,-34.9,2;Belem,-1.5,-48.5,2;Alcantara,-2.3,-44.4,1;Kourou,5.2,-52.7,1;
Buenos Aires,-34.6,-58.4,4;Santiago,-33.4,-70.7,3;Montevideo,-34.9,-56.2,2;Asuncion,-25.3,-57.6,1;Cordoba,-31.4,-64.2,2;Punta Arenas,-53.2,-70.9,1;
Paris,48.9,2.35,4;London,51.5,-0.1,4;Madrid,40.4,-3.7,3;Rome,41.9,12.5,3;Berlin,52.5,13.4,3;Brussels,50.8,4.4,2;Geneva,46.2,6.1,2;Lisbon,38.7,-9.1,2;Vienna,48.2,16.4,2;Amsterdam,52.4,4.9,2;Dublin,53.3,-6.3,2;Milan,45.5,9.2,3;Athens,37.98,23.7,2;
Stockholm,59.3,18.1,2;Oslo,59.9,10.7,2;Helsinki,60.2,24.9,2;Copenhagen,55.7,12.6,2;Reykjavik,64.1,-21.9,1;Nuuk,64.2,-51.7,1;
Warsaw,52.2,21,3;Kyiv,50.45,30.5,3;Bucharest,44.4,26.1,2;Budapest,47.5,19,2;Prague,50.1,14.4,2;Minsk,53.9,27.6,2;Sofia,42.7,23.3,1;
Moscow,55.75,37.6,4;St Petersburg,59.9,30.3,3;Novosibirsk,55,82.9,2;Yekaterinburg,56.8,60.6,2;Vladivostok,43.1,131.9,2;Yakutsk,62,129.7,1;Krasnoyarsk,56,92.9,2;Kazan,55.8,49.1,2;Murmansk,69,33,1;
Ankara,39.9,32.9,3;Istanbul,41,29,4;Tbilisi,41.7,44.8,2;Baku,40.4,49.9,2;Yerevan,40.2,44.5,1;Izmir,38.4,27.1,2;
Riyadh,24.7,46.7,3;Cairo,30,31.2,4;Tehran,35.7,51.4,4;Baghdad,33.3,44.4,3;Dubai,25.2,55.3,3;Jerusalem,31.8,35.2,2;Doha,25.3,51.5,2;Jeddah,21.5,39.2,2;Damascus,33.5,36.3,2;Alexandria,31.2,29.9,2;Muscat,23.6,58.6,1;
Algiers,36.7,3.1,3;Casablanca,33.6,-7.6,3;Tunis,36.8,10.2,2;Tripoli,32.9,13.2,2;Khartoum,15.5,32.5,3;
Lagos,6.5,3.4,4;Accra,5.6,-0.2,3;Dakar,14.7,-17.4,2;Abidjan,5.3,-4,3;Kano,12,8.5,3;Abuja,9.1,7.5,2;Bamako,12.6,-8,2;Niamey,13.5,2.1,1;
Kinshasa,-4.3,15.3,4;Luanda,-8.8,13.2,3;Douala,4.05,9.7,2;Kisangani,0.5,25.2,1;Libreville,0.4,9.5,1;Lubumbashi,-11.7,27.5,2;
Nairobi,-1.3,36.8,3;Addis Ababa,9,38.7,3;Dar es Salaam,-6.8,39.3,3;Kampala,0.3,32.6,2;Mogadishu,2,45.3,2;Antananarivo,-18.9,47.5,2;
Johannesburg,-26.2,28,3;Cape Town,-33.9,18.4,3;Durban,-29.9,31,2;Harare,-17.8,31,2;Windhoek,-22.6,17.1,1;Lusaka,-15.4,28.3,2;Maputo,-26,32.6,2;
Delhi,28.6,77.2,4;Mumbai,19.1,72.9,4;Bangalore,13,77.6,3;Kolkata,22.6,88.4,4;Chennai,13.1,80.3,3;Hyderabad,17.4,78.5,3;Karachi,24.9,67,4;Dhaka,23.8,90.4,4;Islamabad,33.7,73.1,3;Colombo,6.9,79.9,2;Sriharikota,13.7,80.2,1;Kathmandu,27.7,85.3,2;
Tashkent,41.3,69.2,3;Almaty,43.2,76.9,2;Astana,51.2,71.4,2;Baikonur,45.9,63.3,1;Kabul,34.5,69.2,2;Ashgabat,37.9,58.4,1;Ulaanbaatar,47.9,106.9,2;
Bangkok,13.8,100.5,4;Hanoi,21,105.8,3;Ho Chi Minh City,10.8,106.7,3;Singapore,1.35,103.8,3;Kuala Lumpur,3.1,101.7,3;Yangon,16.8,96.2,3;Manila,14.6,121,4;Phnom Penh,11.6,104.9,2;
Jakarta,-6.2,106.8,4;Surabaya,-7.25,112.75,3;Medan,3.6,98.7,2;Makassar,-5.1,119.4,2;Jayapura,-2.5,140.7,1;Biak,-1.2,136.1,1;
Beijing,39.9,116.4,4;Shanghai,31.2,121.5,4;Guangzhou,23.1,113.3,4;Chengdu,30.7,104.1,3;Wuhan,30.6,114.3,3;Xian,34.3,108.9,3;Shenzhen,22.5,114.1,3;Chongqing,29.6,106.5,3;Harbin,45.8,126.6,2;Urumqi,43.8,87.6,2;Lhasa,29.7,91.1,1;Wenchang,19.6,110.95,1;Kunming,25,102.7,2;
Tokyo,35.7,139.7,4;Osaka,34.7,135.5,3;Seoul,37.6,127,4;Busan,35.2,129,3;Pyongyang,39,125.7,2;Sapporo,43.1,141.35,2;Tanegashima,30.4,131,1;Fukuoka,33.6,130.4,2;
Canberra,-35.3,149.1,2;Sydney,-33.9,151.2,3;Melbourne,-37.8,145,3;Perth,-32,115.9,2;Brisbane,-27.5,153,2;Darwin,-12.5,130.8,1;Auckland,-36.85,174.8,2;Port Moresby,-9.4,147.2,1;Alice Springs,-23.7,133.9,1;Suva,-18.1,178.4,1`;
  const CITIES = CITY_TEXT.split(/;\s*/).map((s) => s.trim()).filter(Boolean).map((s) => { const p = s.split(','); return { name: p[0], lat: +p[1], lon: +p[2], cls: +p[3] }; });
  const POPCLS = [0, 1.2, 4, 10, 22];   // MODEL: millions per city class

  /* ---------- resource fields: res, lat, lon, radius (hexes), richness 1..3. SOURCE: well-known deposits (approximate). ---------- */
  const RES = {
    iron: { name: 'Iron ore', short: 'FE', color: '#b0583c' }, alu: { name: 'Bauxite', short: 'AL', color: '#c9a98a' }, ti: { name: 'Titanium', short: 'TI', color: '#8fa6b8' },
    li: { name: 'Lithium', short: 'LI', color: '#d7c9e8' }, u: { name: 'Uranium', short: 'U', color: '#a8c34a' }, re: { name: 'Rare earths', short: 'RE', color: '#d98ab1' }
  };
  const RES_IDS = ['iron', 'alu', 'ti', 'li', 'u', 're'];
  const DEPOSITS = [
    ['iron', -23, 118, 2, 3], ['iron', -6, -50, 2, 3], ['iron', 52, 36, 2, 2], ['iron', 68, 20, 1, 2], ['iron', 21, 85, 2, 2], ['iron', 53, -67, 2, 2], ['iron', 41, 123, 1, 2], ['iron', 47, -93, 1, 2], ['iron', -28, 25, 1, 2], ['iron', 55, 60, 1, 2], ['iron', 47, 33, 1, 2],
    ['alu', 11, -12, 2, 3], ['alu', -14, 142, 2, 2], ['alu', -3, -55, 2, 2], ['alu', 18, -77, 1, 1], ['alu', 21, 84, 1, 2], ['alu', -1, 110, 1, 2], ['alu', 36, 112, 1, 2], ['alu', 60, 60, 1, 2], ['alu', 10, 105, 1, 1],
    ['ti', 59, 6, 1, 2], ['ti', -28, 31, 1, 2], ['ti', 48, -72, 2, 2], ['ti', 10, 76, 1, 2], ['ti', -33, 116, 1, 2], ['ti', 43, 80, 1, 2], ['ti', 62, 60, 1, 1], ['ti', -15, 47, 1, 1],
    ['li', -24, -68, 2, 3], ['li', -32, 118, 1, 2], ['li', 31, 89, 2, 2], ['li', 36, -117, 1, 1], ['li', -19, -66, 1, 3], ['li', 36, -6, 1, 1],
    ['u', 48, 67, 2, 3], ['u', 58, -108, 2, 3], ['u', 17, 8, 1, 2], ['u', -22, 15, 1, 2], ['u', -30, 136, 1, 3], ['u', 54, 113, 1, 2], ['u', 40, 64, 1, 2], ['u', 24, 83, 1, 1], ['u', -2, 26, 1, 1],
    ['re', 41, 110, 2, 3], ['re', 35, -115, 1, 2], ['re', -14, -48, 1, 2], ['re', -28, 122, 1, 3], ['re', 61, -45, 1, 2], ['re', 25, 114, 1, 2], ['re', 66, 33, 1, 2], ['re', -20, 46, 1, 1], ['re', 10, 106, 1, 1]
  ];

  /* ---------- the world: ownership, cities on hexes, resource hexes ---------- */
  const World = { W, H, N, T, TNAME, BLOCS, CITIES, RES, RES_IDS, terrain, POPCLS, TOTAL_H, neighbors, dist, cx, cy, lat, lon, fromLL, gc, hexRing, id, qr, isLand, cube };

  function build() {
    // cities onto land hexes (a coastal city sits on the nearest land hex); a hex holds at most one city
    const taken = new Set(); World.cityAt = new Int16Array(N).fill(-1);
    CITIES.forEach((c, k) => {
      let h = fromLL(c.lat, c.lon);
      if (!isLand(h) || taken.has(h)) {
        let best = -1, bd = 1e9;
        for (const n of hexRing(h, 2)) if (isLand(n) && !taken.has(n) && terrain[n] !== T.ICE) { const d = dist(n, h); if (d < bd) { bd = d; best = n; } }
        if (best >= 0 && (isLand(h) || bd <= 1)) h = best;
        else if (!isLand(h)) terrain[h] = T.PLAINS;       // an island city the 3-degree photo sampling missed: its hex becomes land
      }
      c.hex = h; c.k = k; taken.add(h); World.cityAt[h] = k;
    });
    // capitals
    for (const b of BLOCS) { const c = CITIES.find((x) => x.name === b.cap.replace('Brasilia', 'Brasilia')); b.capCity = c ? c.k : 0; b.capHex = c ? c.hex : fromLL(b.lat, b.lon); }
    // ownership: weighted growth from capitals and anchors over land (multi-source Dijkstra with a small binary heap)
    const owner = new Int8Array(N).fill(-1), cost = new Float32Array(N).fill(1e9);
    const heap = []; const push = (c, h, o) => { heap.push([c, h, o]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    for (const b of BLOCS) {
      push(0, b.capHex, b.i); cost[b.capHex] = 0;
      for (const [la, lo] of b.anchors || []) { let h = fromLL(la, lo); if (!isLand(h)) { let bd = 9; for (const n of hexRing(h, 2)) if (isLand(n) && dist(n, h) < bd) { bd = dist(n, h); h = n; } } if (isLand(h)) { push(1.5, h, b.i); cost[h] = Math.min(cost[h], 1.5); } }
    }
    while (heap.length) {
      const [c, h, o] = pop();
      if (owner[h] >= 0 || c > cost[h] + 1e-6) { if (owner[h] >= 0) continue; }
      if (owner[h] >= 0) continue;
      owner[h] = o;
      for (const n of NB[h]) if (isLand(n) && owner[n] < 0) {
        if (terrain[n] === T.ICE && Math.abs(lat(n)) > 75) continue;   // Antarctica and the polar cap stay unowned
        const nc = c + TCOST[terrain[n]] / BLOCS[o].wt; if (nc < cost[n]) { cost[n] = nc; push(nc, n, o); }
      }
    }
    // islands that growth could not reach go to the nearest capital by great circle
    for (let h = 0; h < N; h++) if (isLand(h) && owner[h] < 0 && Math.abs(lat(h)) < 72) {
      let bo = -1, bd = 1e9;
      for (const b of BLOCS) { const d = gc(lat(h), lon(h), b.lat, b.lon) / b.wt; if (d < bd) { bd = d; bo = b.i; } }
      if (bd < 7000) owner[h] = bo;
    }
    World.owner = owner;
    World.blocHexes = BLOCS.map(() => []);
    for (let h = 0; h < N; h++) if (owner[h] >= 0) World.blocHexes[owner[h]].push(h);
    // each city belongs to the bloc that owns its hex (a city on unowned land goes to the nearest bloc)
    for (const c of CITIES) { c.bloc = owner[c.hex] >= 0 ? owner[c.hex] : 0; }
    // resources
    const res = new Array(N).fill(null), rich = new Uint8Array(N);
    const hash = (h, k) => { let x = (h * 374761393 + k * 668265263) | 0; x = (x ^ (x >>> 13)) * 1274126177; x = x ^ (x >>> 16); return (x >>> 0) / 4294967296; };
    DEPOSITS.forEach((d, k) => {
      const c = fromLL(d[1], d[2]);
      for (const h of hexRing(c, d[3])) {
        if (!isLand(h) || terrain[h] === T.ICE || World.cityAt[h] >= 0) continue;
        const dd = dist(h, c);
        if (dd === 0 || hash(h, k) < 0.62 - 0.2 * dd) { if (!res[h]) { res[h] = d[0]; rich[h] = Math.max(1, d[4] - (dd > 1 ? 1 : 0)); } }
      }
    });
    World.res = res; World.rich = rich;
    // fertile land: plains and forest outside the cold and the dry belt
    World.fertile = new Uint8Array(N);
    for (let h = 0; h < N; h++) if ((terrain[h] === T.PLAINS || terrain[h] === T.FOREST) && Math.abs(lat(h)) < 58) World.fertile[h] = 1;
    // cities of each bloc
    World.blocCities = BLOCS.map(() => []);
    for (const c of CITIES) World.blocCities[c.bloc].push(c.k);
    return World;
  }
  build();
  World.stats = function () {
    let land = 0, own = 0, res = 0; for (let h = 0; h < N; h++) { if (isLand(h)) land++; if (owner0(h)) own++; if (World.res[h]) res++; }
    function owner0(h) { return World.owner[h] >= 0; }
    return { hexes: N, land, owned: own, resourceHexes: res, cities: CITIES.length, blocs: BLOCS.length };
  };
  root.ExodusWorld = World;
  if (typeof module !== 'undefined' && module.exports) module.exports = World;
})(typeof window !== 'undefined' ? window : globalThis);
