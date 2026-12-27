// Theme-aware SVG 6-Axis Life Balance Radar & 6-Month Momentum Sparkline

export const LIFE_AREAS = [
  { id: "health", name: "Health", color: "var(--lp-emerald)" },
  { id: "career", name: "Career", color: "var(--lp-accent-text)" },
  { id: "finance", name: "Finance", color: "var(--lp-sky)" },
  { id: "learning", name: "Learning", color: "var(--lp-violet)" },
  { id: "relationships", name: "Relationships", color: "var(--lp-coral)" },
  { id: "mindset", name: "Mindset", color: "var(--lp-amber)" },
];

export function renderRadarSVG(currentScores = {}, prevScores = null) {
  const cx = 185;
  const cy = 156;
  const maxR = 102;
  const n = LIFE_AREAS.length;

  const pt = (idx, pct) => {
    const a = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  };

  const poly = (scoresObj) =>
    LIFE_AREAS.map((a, i) => pt(i, scoresObj[a.id] ?? 0).map((v) => v.toFixed(1)).join(",")).join(" ");

  const rings = [25, 50, 75, 100]
    .map((pct) => {
      const pts = LIFE_AREAS.map((_, i) => pt(i, pct).map((v) => v.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${pts}" class="radar-ring"/>`;
    })
    .join("");

  const axes = LIFE_AREAS.map((a, i) => {
    const [x, y] = pt(i, 100);
    const [lx, ly] = pt(i, 130);
    return `
      <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="radar-axis"/>
      <text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" text-anchor="middle" class="radar-label">${a.name}</text>
    `;
  }).join("");

  const prevPoly = prevScores ? `<polygon points="${poly(prevScores)}" class="radar-prev"/>` : "";

  const curDots = LIFE_AREAS.map((a, i) => {
    const [x, y] = pt(i, currentScores[a.id] ?? 0);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.4" fill="${a.color}" class="radar-dot"/>`;
  }).join("");

  return `
  <svg class="radar-svg" viewBox="0 0 370 312" aria-label="6-Axis Life Balance Radar">
    ${rings}
    ${axes}
    ${prevPoly}
    <polygon points="${poly(currentScores)}" class="radar-cur"/>
    ${curDots}
  </svg>`;
}

export function renderSparklineSVG(monthlyPoints = []) {
  if (!monthlyPoints.length) {
    return `<div style="color:var(--lp-muted);font-size:12.5px;">Complete a weekly check-in to start your monthly trend.</div>`;
  }
  const w = 360;
  const h = 110;
  const padX = 28;
  const padY = 18;
  const n = monthlyPoints.length;
  const xs = (i) => (n === 1 ? w / 2 : padX + (i / (n - 1)) * (w - padX * 2));
  const ys = (v) => h - padY - (Math.max(0, Math.min(10, v)) / 10) * (h - padY * 2);

  const pts = monthlyPoints.map((p, i) => `${xs(i).toFixed(1)},${ys(p.avg).toFixed(1)}`).join(" ");
  const dots = monthlyPoints
    .map(
      (p, i) => `
      <circle cx="${xs(i).toFixed(1)}" cy="${ys(p.avg).toFixed(1)}" r="4" fill="var(--lp-accent-text)" stroke="var(--lp-surface)" stroke-width="1.6"/>
      <text x="${xs(i).toFixed(1)}" y="${(ys(p.avg) - 9).toFixed(1)}" text-anchor="middle" fill="var(--lp-ink)" font-family="var(--lp-mono)" font-size="9.5" font-weight="700">${p.avg.toFixed(1)}</text>
      <text x="${xs(i).toFixed(1)}" y="${h - 2}" text-anchor="middle" fill="var(--lp-muted)" font-family="var(--lp-mono)" font-size="8.8">${p.label}</text>
    `
    )
    .join("");

  return `
  <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;" aria-label="Monthly Life Balance Trend">
    <line x1="${padX}" y1="${ys(5)}" x2="${w - padX}" y2="${ys(5)}" stroke="var(--lp-edge)" stroke-dasharray="3 3"/>
    ${n > 1 ? `<polyline points="${pts}" fill="none" stroke="var(--lp-accent-text)" stroke-width="2.2" stroke-linejoin="round"/>` : ""}
    ${dots}
  </svg>`;
}
