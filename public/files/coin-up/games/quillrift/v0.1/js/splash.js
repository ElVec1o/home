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
  const cx = w / 2, cy = (head + foot) / 2, R = Math.max(30, Math.min(w * 0.36, (foot - head - 16) / 2.7));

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

  const shade = g.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "rgba(6,4,3,.75)");
  shade.addColorStop(0.28, "rgba(6,4,3,0)");
  shade.addColorStop(0.72, "rgba(6,4,3,0)");
  shade.addColorStop(1, "rgba(6,4,3,.85)");
  g.fillStyle = shade;
  g.fillRect(0, 0, w, h);
}
