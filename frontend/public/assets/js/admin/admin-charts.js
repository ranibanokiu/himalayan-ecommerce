import { esc, formatPKR } from "../utils.js";

/** Pure lightweight SVG bar chart for HIMALAYAN Admin Analytics */
export function renderMonthlySalesChart(container, series) {
  if (!container) return;
  if (!series || !series.length) {
    container.innerHTML = `<div class="h-56 flex items-center justify-center text-xs text-[#9B8065] border border-dashed border-[#D8C7B1]">No completed sales recorded yet. Chart updates automatically as orders arrive.</div>`;
    return;
  }

  const maxVal = Math.max(...series.map((s) => Number(s.revenue || 0)), 1);
  const width = 680;
  const height = 240;
  const padX = 36;
  const padBottom = 34;
  const plotH = height - padBottom - 20;
  const barW = Math.min(44, Math.floor((width - padX * 2) / series.length) - 10);

  const bars = series
    .map((point, idx) => {
      const h = Math.max(4, Math.round((point.revenue / maxVal) * plotH));
      const step = (width - padX * 2) / series.length;
      const x = padX + idx * step + (step - barW) / 2;
      const y = height - padBottom - h;
      return `
        <g>
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="2" fill="#75523B">
            <title>${esc(point.month)}: ${formatPKR(point.revenue)} (${point.orders} orders)</title>
          </rect>
          <text x="${x + barW / 2}" y="${height - 12}" text-anchor="middle" font-size="10" fill="#9B8065">${esc(point.month)}</text>
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="9" fill="#29251F">${Math.round(point.revenue / 1000)}k</text>
        </g>
      `;
    })
    .join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" class="w-full h-60 overflow-visible" role="img" aria-label="Monthly sales revenue chart">
      <line x1="${padX}" y1="${height - padBottom}" x2="${width - padX}" y2="${height - padBottom}" stroke="#E2D7C8" stroke-width="1"/>
      ${bars}
    </svg>
  `;
}
