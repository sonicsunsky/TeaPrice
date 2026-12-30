/**
 * Pure inline SVG charts for TeaPrice (zero heavy chart library dependencies)
 */

export function renderSparkline(history, yoyChange) {
  const values = history.map((d) => d.price);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 96;
  const h = 30;
  const padX = 4;
  const padY = 5;

  const points = values.map((val, i) => {
    const x = padX + (i / (values.length - 1)) * (w - padX * 2);
    const y = h - padY - ((val - min) / range) * (h - padY * 2);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
  const strokeColor =
    yoyChange > 0.5 ? 'var(--trend-up)' : yoyChange < -0.5 ? 'var(--trend-down)' : 'var(--accent-tea)';
  const last = points[points.length - 1];

  return `
    <svg class="sparkline-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="5-year price trend">
      <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="${last[0]}" cy="${last[1]}" r="2.6" fill="${strokeColor}" />
    </svg>
  `;
}

export function renderHistoryChart(history, formatPriceFn) {
  const values = history.map((d) => d.price);
  const min = Math.min(...values) * 0.85;
  const max = Math.max(...values) * 1.08;
  const range = max - min || 1;

  const w = 520;
  const h = 190;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 34;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  const pts = history.map((d, i) => {
    const x = padLeft + (i / (history.length - 1)) * plotW;
    const y = padTop + plotH - ((d.price - min) / range) * plotH;
    return { ...d, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaPath = `${linePath} L${pts[pts.length - 1].x},${padTop + plotH} L${pts[0].x},${padTop + plotH} Z`;

  const gridTicks = [0, 0.5, 1].map((t) => {
    const val = min + t * range;
    const y = Number((padTop + plotH - t * plotH).toFixed(1));
    return { val, y };
  });

  return `
    <svg class="history-chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="2022 to 2026 reference price chart">
      <defs>
        <linearGradient id="teaAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="hsl(154, 37%, 24%)" stop-opacity="0.18" />
          <stop offset="100%" stop-color="hsl(154, 37%, 24%)" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridTicks
        .map(
          (tick) => `
        <line x1="${padLeft}" y1="${tick.y}" x2="${w - padRight}" y2="${tick.y}" stroke="hsla(156, 20%, 15%, 0.1)" stroke-dasharray="3 3" />
        <text x="${padLeft - 8}" y="${tick.y + 4}" text-anchor="end" class="chart-axis-label">${formatPriceFn(tick.val)}</text>
      `
        )
        .join('')}
      <path d="${areaPath}" fill="url(#teaAreaGrad)" />
      <path d="${linePath}" fill="none" stroke="hsl(154, 37%, 22%)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
      ${pts
        .map(
          (p) => `
        <circle cx="${p.x}" cy="${p.y}" r="4.2" fill="var(--bg-surface)" stroke="hsl(154, 37%, 22%)" stroke-width="2.2" />
        <text x="${p.x}" y="${p.y - 10}" text-anchor="middle" class="chart-value-label">${formatPriceFn(p.price)}</text>
        <text x="${p.x}" y="${h - 10}" text-anchor="middle" class="chart-axis-label">${p.year}</text>
      `
        )
        .join('')}
    </svg>
  `;
}

export function renderSensoryBars(sensory, labels) {
  const keys = ['aroma', 'sweetness', 'body', 'astringency', 'aging'];
  return `
    <div class="sensory-list">
      ${keys
        .map(
          (k) => `
        <div class="sensory-row">
          <span class="sensory-name">${labels[k]}</span>
          <div class="sensory-track" role="progressbar" aria-valuenow="${sensory[k]}" aria-valuemin="0" aria-valuemax="100">
            <div class="sensory-fill" style="width: ${sensory[k]}%"></div>
          </div>
          <span class="sensory-score">${sensory[k]}</span>
        </div>
      `
        )
        .join('')}
    </div>
  `;
}
