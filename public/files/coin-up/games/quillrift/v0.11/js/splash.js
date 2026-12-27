/* splash art: an eclipse, three rings of letters turning round it and a quill across the page */
export function drawSplash(canvas, t) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
  const g = canvas.getContext("2d");
  g.setTransform(d, 0, 0, d, 0, 0);
  /* the orrery takes the room the logo and the button leave */
  const head = canvas.parentElement.querySelector(".top").getBoundingClientRect().bottom;
  const foot = canvas.parentElement.querySelector(".bottom").getBoundingClientRect().top;
  const cx = w / 2, cy = (head + foot) / 2, R = Math.max(30, Math.min(w * 0.36, (foot - head - 16) / 2.55));

  const sky = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.7);
  sky.addColorStop(0, "#4a2c18");
  sky.addColorStop(0.4, "#1d130d");
  sky.addColorStop(1, "#0a0705");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.8 + i * 2.3));
    g.fillStyle = i % 5 ? "#f4ead7" : "#e8a04a";
    g.fillRect((i * 137.5) % w, (i * i * 53.7) % h, i % 9 ? 1.5 : 3, i % 9 ? 1.5 : 3);
  }
  g.globalAlpha = 1;
  scriptorium(g, w, h, cx, cy, R, t);

  g.save();
  g.translate(cx, cy);
  for (let i = 0; i < 24; i++) {
    g.rotate(Math.PI / 12);
    g.fillStyle = `rgba(232,160,74,${0.03 + 0.025 * Math.sin(t * 1.3 + i)})`;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(R * 1.9, -R * 0.11);
    g.lineTo(R * 1.9, R * 0.11);
    g.fill();
  }
  const rings = [["INK", 0.6, 0.5], ["WORDS", 0.9, -0.3], ["QUILLRIFT", 1.22, 0.18]];
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const [word, r, speed] of rings) {
    g.strokeStyle = "rgba(179,162,140,.35)";
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, R * r, 0, 7);
    g.stroke();
    g.font = `700 ${Math.round(R * 0.2)}px Quill, Georgia, serif`;
    for (let i = 0; i < word.length; i++) {
      const a = t * speed + (i / word.length) * Math.PI * 2;
      const x = Math.cos(a) * R * r, y = Math.sin(a) * R * r;
      g.fillStyle = "#14100c";
      g.beginPath();
      g.arc(x, y, R * 0.11, 0, 7);
      g.fill();
      g.strokeStyle = "#e8a04a";
      g.stroke();
      g.fillStyle = "#f4ead7";
      g.fillText(word[i], x, y + 1);
    }
  }
  /* the eclipse */
  const m = R * 0.34;
  g.save();
  g.shadowColor = "#e8a04a";
  g.shadowBlur = m;
  g.fillStyle = "#f4ead7";
  g.beginPath();
  g.arc(0, 0, m, 0, 7);
  g.fill();
  g.restore();
  g.save();
  g.beginPath();
  g.arc(0, 0, m, 0, 7);
  g.clip();
  g.fillStyle = "#170f0b";
  g.beginPath();
  g.arc(m * (0.55 + 0.35 * Math.sin(t * 0.5)), -m * 0.12, m, 0, 7);
  g.fill();
  g.restore();
  /* the quill */
  g.rotate(-0.75 + Math.sin(t * 0.9) * 0.06);
  g.translate(R * 0.1, R * 0.05);
  g.fillStyle = "#f4ead7";
  g.strokeStyle = "#7a5a3a";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-R * 0.2, 0);
  g.quadraticCurveTo(R * 0.45, -R * 0.42, R * 1.45, -R * 0.08);
  g.quadraticCurveTo(R * 0.7, R * 0.04, -R * 0.2, 0);
  g.fill();
  g.beginPath();
  g.moveTo(-R * 0.55, R * 0.02);
  g.quadraticCurveTo(R * 0.5, -R * 0.14, R * 1.4, -R * 0.08);
  for (let i = 1; i < 7; i++) {
    g.moveTo(R * i * 0.18, -R * 0.09);
    g.lineTo(R * (i * 0.18 + 0.14), -R * (0.26 - i * 0.02));
  }
  g.stroke();
  g.restore();
  writingDesk(g, w, h, cx, t);
  flyingTiles(g, w, h, cx, cy, R, t);

  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "rgba(6,4,3,.6)");
  shade.addColorStop(0.24, "rgba(6,4,3,0)");
  shade.addColorStop(0.8, "rgba(6,4,3,0)");
  shade.addColorStop(1, "rgba(6,4,3,.55)");
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
}

const rnd = (n) => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v); };

/* the room: an arched window onto the night, and shelves of books up both walls */
function scriptorium(g, w, h, cx, cy, R, t) {
  const half = Math.min(w * 0.5 - 14, R * 1.75), spring = cy - R * 0.55, top = spring - half * 0.8;
  const arch = () => { g.beginPath(); g.moveTo(cx - half, h); g.lineTo(cx - half, spring); g.bezierCurveTo(cx - half, top, cx + half, top, cx + half, spring); g.lineTo(cx + half, h); g.closePath(); };
  g.save();
  arch();
  g.clip();
  const night = g.createLinearGradient(0, top, 0, h);
  night.addColorStop(0, "#0d1030");
  night.addColorStop(0.55, "#3a1f4a");
  night.addColorStop(1, "#8a4a28");
  g.fillStyle = night;
  g.fillRect(cx - half, 0, half * 2, h);
  for (let i = 0; i < 130; i++) {
    g.globalAlpha = 0.3 + 0.6 * Math.abs(Math.sin(t * 0.7 + i));
    g.fillStyle = "#fff4d8";
    g.fillRect(cx - half + rnd(i) * half * 2, top * 0.6 + rnd(i + 40) * (cy + R - top), i % 11 ? 1.5 : 3, i % 11 ? 1.5 : 3);
  }
  g.globalAlpha = 1;
  g.restore();
  g.strokeStyle = "#8a5a2a";
  g.lineWidth = 9;
  arch();
  g.stroke();
  g.strokeStyle = "#e8a04a";
  g.lineWidth = 2;
  arch();
  g.stroke();

  const wall = cx - half - 8;
  if (wall < 12) return;
  const cloth = ["#7a2230", "#1f4a44", "#8a6a24", "#2c3060", "#5a3218", "#44204a"];
  const rowH = Math.max(34, Math.min(92, h / 8));
  for (const side of [0, 1]) {
    const x0 = side ? w - wall : 0;
    g.fillStyle = "#1c1009";
    g.fillRect(x0, 0, wall, h);
    for (let y = rowH, r = 0; y < h + rowH; y += rowH, r++) {
      for (let x = x0 + 3, i = 0; x < x0 + wall - 3; i++) {
        const n = side * 977 + r * 61 + i, bw = 6 + rnd(n) * 11, bh = rowH * (0.55 + rnd(n + 3) * 0.33);
        const width = Math.min(bw, x0 + wall - 3 - x);
        g.fillStyle = cloth[Math.floor(rnd(n + 7) * cloth.length)];
        g.fillRect(x, y - bh - 6, width, bh);
        g.fillStyle = "rgba(255,226,160,.45)";
        g.fillRect(x, y - bh - 2, width, 2);
        g.fillRect(x, y - 14, width, 2);
        x += bw + 1.5;
      }
      g.fillStyle = "#6a421f";
      g.fillRect(x0, y - 6, wall, 6);
      g.fillStyle = "#2c1a0c";
      g.fillRect(x0, y, wall, 4);
    }
    g.fillStyle = "#8a5a2a";
    g.fillRect(side ? x0 : x0 + wall - 6, 0, 6, h);
  }
}

/* the desk at the foot: parchment, ink and two candles */
function writingDesk(g, w, h, cx, t) {
  const d = Math.max(56, h * 0.14), y = h - d;
  const wood = g.createLinearGradient(0, y, 0, h);
  wood.addColorStop(0, "#7a4a22");
  wood.addColorStop(0.12, "#4a2a12");
  wood.addColorStop(1, "#1c0f07");
  g.fillStyle = wood;
  g.fillRect(0, y, w, d);
  g.fillStyle = "#c98a48";
  g.fillRect(0, y, w, 2);
  const span = Math.min(w * 0.44, 420);
  for (const [side, size] of [[-1, 1], [1, 0.75]]) {
    const x = cx + side * span, ch = d * 0.55 * size, base = y + d * 0.2;
    g.fillStyle = "#e9d9b4";
    g.fillRect(x - 7, base - ch, 14, ch);
    g.fillStyle = "#c9a96a";
    g.fillRect(x - 13, base, 26, 6);
    const flame = 9 + Math.sin(t * 9 + side) * 1.6;
    const halo = g.createRadialGradient(x, base - ch - 8, 0, x, base - ch - 8, d * 1.25);
    halo.addColorStop(0, "rgba(255,190,90,.55)");
    halo.addColorStop(1, "rgba(255,190,90,0)");
    g.fillStyle = halo;
    g.fillRect(x - d * 1.3, base - ch - d * 1.3, d * 2.6, d * 2.6);
    g.fillStyle = "#ffd76a";
    g.beginPath();
    g.ellipse(x, base - ch - flame, 4.5, flame, 0, 0, 7);
    g.fill();
  }
  for (const [off, tilt] of [[-span * 0.55, -0.12], [span * 0.55, 0.1]]) {
    g.save();
    g.translate(cx + off, y + d * 0.42);
    g.rotate(tilt);
    g.fillStyle = "#ead9b0";
    g.fillRect(-42, -d * 0.24, 84, d * 0.5);
    g.fillStyle = "#7a5a3a";
    for (let i = 0; i < 4; i++) g.fillRect(-34, -d * 0.16 + i * d * 0.1, 68 - rnd(i + off) * 22, 2);
    g.restore();
  }
  g.fillStyle = "#14101c";
  g.beginPath();
  g.ellipse(cx - span * 0.8, y + d * 0.32, 17, 13, 0, 0, 7);
  g.fill();
  g.fillRect(cx - span * 0.8 - 8, y + d * 0.32 - 22, 16, 12);
  g.fillStyle = "#7f8cff";
  g.fillRect(cx - span * 0.8 - 8, y + d * 0.32 - 22, 16, 3);
}

/* letters lifting off the page */
function flyingTiles(g, w, h, cx, cy, R, t) {
  const word = "BINDTHEVERSE";
  const reach = Math.min(w / 2 - 22, R * 2.3);
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 0; i < word.length; i++) {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
    const x = cx + side * (R * 1.38 + rnd(i + 2) * Math.max(0, reach - R * 1.38));
    const y = cy - R * 1.1 + (k / 5) * R * 2.5 + Math.sin(t * 1.1 + i * 1.7) * 7;
    const s = Math.max(17, R * (0.17 + rnd(i) * 0.07));
    g.save();
    g.translate(x, y);
    g.rotate(Math.sin(t * 0.7 + i) * 0.22 + (rnd(i + 9) - 0.5) * 0.4);
    g.shadowColor = "#ffb85a";
    g.shadowBlur = s * 0.6;
    g.fillStyle = "#f4e4bc";
    g.fillRect(-s / 2, -s / 2, s, s);
    g.shadowBlur = 0;
    g.fillStyle = "#c9a05a";
    g.fillRect(-s / 2, s / 2 - 3, s, 3);
    g.fillStyle = "#2a1608";
    g.font = `700 ${Math.round(s * 0.72)}px Quill, Georgia, serif`;
    g.fillText(word[i], 0, 0);
    g.restore();
  }
}
