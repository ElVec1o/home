// SCRIPT (not real input): runs the headless bots' mayor/planner strategy inside the live page, to fast-forward a game to its end.
(async function () {
  const src = await (await fetch('/parts/landfall/bots.js?x=' + Date.now())).text();
  const mods = { './model.js': window.PlanetModel, './settle.js': window.Settle, './colony.js': window.Colony };
  const module = { exports: {} };
  new Function('require', 'module', 'exports', src)((p) => mods[p], module, module.exports);
  window.__bots = module.exports;
  window.__r = module.exports.rng(12345);
  window.__ff = function (years) {
    const S = Proxima.S, t0 = performance.now(); let y = 0;
    for (; y < years; y++) {
      window.__bots.STRATS.planner(S, window.__r);
      for (let m = 0; m < 12; m++) window.__landfall.advance(false);
      if (S.won || S.colony.lost) break;
      if (performance.now() - t0 > 8000) { y++; break; }
    }
    return { year: S.year, pop: Math.round(S.colony.pop), n: S.colony.settlements.length, won: S.won, lost: S.colony.lost, land: S.colony.colonised, ms: Math.round(performance.now() - t0), ran: y };
  };
  return 'ok';
})()
