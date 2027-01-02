/* relics: every sixth binding the margin offers two; one is kept for the rest of the run */
export const RELIC_EVERY = 6;
export const RELICS = [
  { id: "wick", name: "Tallow wick", text: "The page holds 6 more light, and is lit by 6 now." },
  { id: "water", name: "Still water", text: "The eclipse drains the page 10% more slowly." },
  { id: "lash", name: "Twin lash", text: "Gain a lash now, and carry up to three." },
  { id: "glass", name: "Reading glass", text: "Whispers cost half the light." },
  { id: "ink", name: "Red ink", text: "A refused word costs half the light." },
  { id: "gilt", name: "Fine nib", text: "Dead-centre snares are worth 90, not 50." },
  { id: "long", name: "Long hand", text: "Words of six letters or more score 20% more." },
  { id: "echo", name: "Echo stone", text: "A broken resonance keeps half its chain, up to 3." },
];
export const relicById = (id) => RELICS.find((relic) => relic.id === id);
