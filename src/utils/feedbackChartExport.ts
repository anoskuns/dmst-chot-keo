/**
 * High-DPI (2x Retina) native Canvas PNG exporter for Chốt Kèo Admin Beta Survey charts.
 * Zero external dependencies, immune to Tailwind v4 oklch() / CORS html2canvas failures,
 * and renders crisp Vietnamese "Be Vietnam Pro" typography ready for slides & reports.
 */

const FONT_FAMILY = '"Be Vietnam Pro", system-ui, -apple-system, sans-serif';
const MONO_FAMILY = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

export interface ExportBarItem {
  label: string;
  count: number;
  pct: number;
  color: string;
  badge?: string;
}

export interface ExportDonutItem {
  label: string;
  count: number;
  pct: number;
  color: string;
}

export interface ExportKpiItem {
  label: string;
  value: string;
  subtext: string;
  accentColor: string;
}

export interface ExportDailyBucket {
  key: string;
  label: string;
  count: number;
}

export interface FullReportExportPayload {
  totalResponses: number;
  filterSummary?: string;
  kpis: ExportKpiItem[];
  ratingItems: ExportBarItem[];
  reuseDonut: { centerValue: string; centerCaption: string; items: ExportDonutItem[] };
  frictionItems: ExportBarItem[];
  deviceDonut: { centerValue: string; centerCaption: string; items: ExportDonutItem[] };
  modeItems: ExportBarItem[];
  completionItems: ExportBarItem[];
}

function getTodayVi(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

async function createHiDpiCanvas(
  logicalWidth: number,
  logicalHeight: number,
  scale = 2
): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if font readiness check fails
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalWidth * scale);
  canvas.height = Math.round(logicalHeight * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xuất ảnh Canvas.');
  ctx.scale(scale, scale);

  // Clean white report background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);
  return { canvas, ctx };
}

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL('image/png', 1.0);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  padX: number,
  totalResponses: number,
  filterSummary?: string
) {
  const lineY = height - 46;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, lineY);
  ctx.lineTo(width - padX, lineY);
  ctx.stroke();

  ctx.font = `600 12px ${FONT_FAMILY}`;
  ctx.fillStyle = '#c83b00';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Chốt Kèo', padX, height - 23);

  const brandW = ctx.measureText('Chốt Kèo').width;
  ctx.font = `400 12px ${FONT_FAMILY}`;
  ctx.fillStyle = '#64748b';
  const metaParts = [`n = ${totalResponses} phiếu`, getTodayVi()];
  if (filterSummary) metaParts.push(filterSummary);
  ctx.fillText(`  ·  ${metaParts.join('  ·  ')}`, padX + brandW, height - 23);
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  padX: number,
  topY: number,
  title: string,
  subtitle?: string
): number {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 20px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText(title, padX, topY);

  if (subtitle) {
    ctx.font = `400 13px ${FONT_FAMILY}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(subtitle, padX, topY + 29);
    return topY + 62;
  }
  return topY + 40;
}

/* ==================== BLOCK RENDERERS (REUSED BY SINGLE & FULL REPORT) ==================== */

function renderHorizontalBarsBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  items: ExportBarItem[],
  rowGap = 44
) {
  items.forEach((item, idx) => {
    const rowY = y + idx * rowGap;
    const countStr = `${item.count} (${item.pct.toFixed(0)}%)`;

    ctx.font = `600 13px ${MONO_FAMILY}`;
    const countWidth = ctx.measureText(countStr).width;

    let badgeWidth = 0;
    if (item.badge) {
      ctx.font = `700 10px ${FONT_FAMILY}`;
      badgeWidth = ctx.measureText(item.badge).width + 20;
    }

    ctx.font = `500 13px ${FONT_FAMILY}`;
    ctx.fillStyle = '#1e293b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const maxLabelW = Math.max(80, width - countWidth - badgeWidth - 16);
    const labelText = truncateText(ctx, item.label, maxLabelW);
    ctx.fillText(labelText, x, rowY);

    if (item.badge) {
      const labelW = ctx.measureText(labelText).width;
      const bx = x + labelW + 8;
      ctx.font = `700 10px ${FONT_FAMILY}`;
      const bw = ctx.measureText(item.badge).width + 12;
      drawRoundedRect(ctx, bx, rowY - 1, bw, 18, 5);
      ctx.fillStyle = '#fff1f2';
      ctx.fill();
      ctx.strokeStyle = '#fecdd3';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#be123c';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.badge, bx + 6, rowY + 8);
    }

    ctx.font = `600 13px ${MONO_FAMILY}`;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(countStr, x + width, rowY);

    // Track
    const barY = rowY + 22;
    const barH = 10;
    drawRoundedRect(ctx, x, barY, width, barH, 5);
    ctx.fillStyle = '#f1f5f9';
    ctx.fill();

    // Fill
    const fillW = item.count > 0 ? Math.max(10, (item.pct / 100) * width) : 0;
    if (fillW > 0) {
      drawRoundedRect(ctx, x, barY, Math.min(width, fillW), barH, 5);
      ctx.fillStyle = item.color;
      ctx.fill();
    }
  });
}

function renderDonutBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  centerValue: string,
  centerCaption: string,
  items: ExportDonutItem[]
) {
  const radius = 64;
  const strokeW = 20;
  const cx = x + radius + strokeW / 2 + 6;
  const cy = y + radius + strokeW / 2 + 6;

  // Background track ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = strokeW;
  ctx.stroke();

  // Colored segments
  let startAngle = -Math.PI / 2;
  for (const seg of items) {
    if (seg.pct <= 0) continue;
    const sweep = (seg.pct / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, startAngle + sweep);
    ctx.strokeStyle = seg.color;
    ctx.lineWidth = strokeW;
    ctx.lineCap = 'butt';
    ctx.stroke();
    startAngle += sweep;
  }

  // Center text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 24px ${MONO_FAMILY}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText(centerValue, cx, cy - 8);

  ctx.font = `500 11px ${FONT_FAMILY}`;
  ctx.fillStyle = '#64748b';
  ctx.fillText(centerCaption, cx, cy + 14);

  // Legend on right
  const legendX = cx + radius + strokeW / 2 + 28;
  const legendW = Math.max(140, x + width - legendX);
  const startLegendY = cy - ((items.length - 1) * 32) / 2;

  items.forEach((seg, idx) => {
    const ly = startLegendY + idx * 32;
    ctx.beginPath();
    ctx.arc(legendX + 5, ly, 5, 0, Math.PI * 2);
    ctx.fillStyle = seg.color;
    ctx.fill();

    const valueStr = `${seg.count} (${seg.pct.toFixed(0)}%)`;
    ctx.font = `600 13px ${MONO_FAMILY}`;
    const valW = ctx.measureText(valueStr).width;

    ctx.font = `500 13px ${FONT_FAMILY}`;
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const labelStr = truncateText(ctx, seg.label, Math.max(60, legendW - valW - 24));
    ctx.fillText(labelStr, legendX + 18, ly);

    ctx.font = `600 13px ${MONO_FAMILY}`;
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'right';
    ctx.fillText(valueStr, legendX + legendW, ly);
  });
}

function renderKpiCardsBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  kpis: ExportKpiItem[]
) {
  const gap = 14;
  const cardW = (width - gap * (kpis.length - 1)) / kpis.length;
  const cardH = 104;

  kpis.forEach((kpi, idx) => {
    const cx = x + idx * (cardW + gap);
    drawRoundedRect(ctx, cx, y, cardW, cardH, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Small top accent bar
    drawRoundedRect(ctx, cx + 16, y + 14, 24, 4, 2);
    ctx.fillStyle = kpi.accentColor;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `600 12px ${FONT_FAMILY}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(truncateText(ctx, kpi.label, cardW - 32), cx + 16, y + 26);

    ctx.font = `700 26px ${MONO_FAMILY}`;
    ctx.fillStyle = '#0f172a';
    ctx.fillText(kpi.value, cx + 16, y + 46);

    ctx.font = `500 11px ${FONT_FAMILY}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(truncateText(ctx, kpi.subtext, cardW - 32), cx + 16, y + 80);
  });
}

/* ==================== PUBLIC EXPORT FUNCTIONS ==================== */

export async function exportKpiSummaryPng(params: {
  kpis: ExportKpiItem[];
  totalResponses: number;
  filterSummary?: string;
}): Promise<void> {
  const width = 960;
  const height = 270;
  const padX = 36;
  const { canvas, ctx } = await createHiDpiCanvas(width, height);

  const bodyY = drawHeader(
    ctx,
    padX,
    28,
    'Tổng quan Khảo sát Beta — Chốt Kèo',
    '4 chỉ số cốt lõi đo mức độ hài lòng, hoàn thành chốt kèo và tỷ lệ muốn dùng lại.'
  );
  renderKpiCardsBlock(ctx, padX, bodyY + 4, width - padX * 2, params.kpis);
  drawFooter(ctx, width, height, padX, params.totalResponses, params.filterSummary);
  triggerCanvasDownload(canvas, `chot-keo-kpi-tong-quan-${getTodayIso()}.png`);
}

export async function exportHorizontalBarChartPng(params: {
  slug: string;
  title: string;
  subtitle?: string;
  items: ExportBarItem[];
  totalResponses: number;
  filterSummary?: string;
}): Promise<void> {
  const width = 760;
  const padX = 36;
  const rowGap = 46;
  const headerHeight = params.subtitle ? 96 : 74;
  const bodyHeight = Math.max(120, params.items.length * rowGap);
  const footerHeight = 64;
  const height = headerHeight + bodyHeight + footerHeight;

  const { canvas, ctx } = await createHiDpiCanvas(width, height);
  const bodyY = drawHeader(ctx, padX, 28, params.title, params.subtitle);
  renderHorizontalBarsBlock(ctx, padX, bodyY + 6, width - padX * 2, params.items, rowGap);
  drawFooter(ctx, width, height, padX, params.totalResponses, params.filterSummary);
  triggerCanvasDownload(canvas, `chot-keo-${params.slug}-${getTodayIso()}.png`);
}

export async function exportDonutChartPng(params: {
  slug: string;
  title: string;
  subtitle?: string;
  centerValue: string;
  centerCaption: string;
  items: ExportDonutItem[];
  totalResponses: number;
  filterSummary?: string;
}): Promise<void> {
  const width = 700;
  const height = 340;
  const padX = 36;

  const { canvas, ctx } = await createHiDpiCanvas(width, height);
  const bodyY = drawHeader(ctx, padX, 28, params.title, params.subtitle);
  renderDonutBlock(
    ctx,
    padX,
    bodyY + 12,
    width - padX * 2,
    params.centerValue,
    params.centerCaption,
    params.items
  );
  drawFooter(ctx, width, height, padX, params.totalResponses, params.filterSummary);
  triggerCanvasDownload(canvas, `chot-keo-${params.slug}-${getTodayIso()}.png`);
}

export async function exportDailyTrendChartPng(params: {
  buckets: ExportDailyBucket[];
  totalResponses: number;
  filterSummary?: string;
}): Promise<void> {
  const width = 820;
  const height = 360;
  const padX = 36;

  const { canvas, ctx } = await createHiDpiCanvas(width, height);
  const bodyY = drawHeader(
    ctx,
    padX,
    28,
    'Xu hướng phản hồi 14 ngày gần nhất',
    'Số lượng phiếu khảo sát gửi về theo từng ngày.'
  );

  const chartX = padX;
  const chartY = bodyY + 20;
  const chartW = width - padX * 2;
  const chartH = 155;
  const maxVal = Math.max(1, ...params.buckets.map((b) => b.count));

  // Horizontal grid lines
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const gy = chartY + (chartH / 3) * i;
    ctx.beginPath();
    ctx.moveTo(chartX, gy);
    ctx.lineTo(chartX + chartW, gy);
    ctx.stroke();
  }

  const gap = 8;
  const barW = (chartW - gap * (params.buckets.length - 1)) / params.buckets.length;

  params.buckets.forEach((b, idx) => {
    const bx = chartX + idx * (barW + gap);
    const barH = b.count > 0 ? Math.max(10, (b.count / maxVal) * (chartH - 18)) : 4;
    const by = chartY + chartH - barH;

    drawRoundedRect(ctx, bx, by, barW, barH, 5);
    ctx.fillStyle = b.count > 0 ? '#ea580c' : '#e2e8f0';
    ctx.fill();

    if (b.count > 0) {
      ctx.font = `700 11px ${MONO_FAMILY}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(b.count), bx + barW / 2, by - 4);
    }

    // Show every other date label + last day to avoid crowding
    if (idx % 2 === 0 || idx === params.buckets.length - 1) {
      ctx.font = `500 10px ${MONO_FAMILY}`;
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(
        idx === params.buckets.length - 1 ? 'Hôm nay' : b.label,
        bx + barW / 2,
        chartY + chartH + 8
      );
    }
  });

  drawFooter(ctx, width, height, padX, params.totalResponses, params.filterSummary);
  triggerCanvasDownload(canvas, `chot-keo-xu-huong-14-ngay-${getTodayIso()}.png`);
}

export async function exportFullFeedbackReportPng(
  payload: FullReportExportPayload
): Promise<void> {
  const width = 1160;
  const padX = 40;
  const colGap = 24;
  const innerW = width - padX * 2;
  const halfW = (innerW - colGap) / 2;

  const frictionRowsH = Math.max(5, payload.frictionItems.length) * 38;
  const row1H = 260;
  const row2H = Math.max(250, frictionRowsH + 74);
  const row3H = Math.max(220, Math.max(payload.modeItems.length, payload.completionItems.length) * 42 + 68);
  const height = 104 + 124 + row1H + row2H + row3H + 120;

  const { canvas, ctx } = await createHiDpiCanvas(width, height);

  // Subtle top canvas tint header band
  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(0, 0, width, 92);
  ctx.strokeStyle = '#fed7aa';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 92);
  ctx.lineTo(width, 92);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 24px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Báo cáo Khảo sát Trải nghiệm — Chốt Kèo', padX, 22);

  ctx.font = `500 13px ${FONT_FAMILY}`;
  ctx.fillStyle = '#9a3412';
  const subParts = [`Tổng hợp ${payload.totalResponses} phiếu phản hồi`, `Ngày xuất: ${getTodayVi()}`];
  if (payload.filterSummary) subParts.push(`Bộ lọc: ${payload.filterSummary}`);
  ctx.fillText(subParts.join('  ·  '), padX, 56);

  // KPI strip
  let cursorY = 112;
  renderKpiCardsBlock(ctx, padX, cursorY, innerW, payload.kpis);
  cursorY += 126;

  const drawPanelCard = (x: number, y: number, w: number, h: number, title: string) => {
    drawRoundedRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 15px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0f172a';
    ctx.fillText(title, x + 20, y + 18);
  };

  // Row 1: Q4 Rating + Q6 Reuse Donut
  drawPanelCard(padX, cursorY, halfW, row1H, 'Câu 4 · Phân bố điểm hài lòng (1–5 sao)');
  renderHorizontalBarsBlock(ctx, padX + 20, cursorY + 54, halfW - 40, payload.ratingItems, 39);

  drawPanelCard(padX + halfW + colGap, cursorY, halfW, row1H, 'Câu 6 · Ý định gửi link Chốt Kèo dùng lại');
  renderDonutBlock(
    ctx,
    padX + halfW + colGap + 20,
    cursorY + 62,
    halfW - 40,
    payload.reuseDonut.centerValue,
    payload.reuseDonut.centerCaption,
    payload.reuseDonut.items
  );
  cursorY += row1H + 22;

  // Row 2: Q5 Friction Ranked + Q2 Device Donut
  const leftW2 = Math.round(innerW * 0.56);
  const rightW2 = innerW - leftW2 - colGap;
  drawPanelCard(padX, cursorY, leftW2, row2H, 'Câu 5 · Bảng xếp hạng điểm nghẽn / bước khó dùng');
  renderHorizontalBarsBlock(ctx, padX + 20, cursorY + 54, leftW2 - 40, payload.frictionItems, 38);

  drawPanelCard(padX + leftW2 + colGap, cursorY, rightW2, row2H, 'Câu 2 · Thiết bị & ứng dụng mở web');
  renderDonutBlock(
    ctx,
    padX + leftW2 + colGap + 20,
    cursorY + Math.round((row2H - 160) / 2) + 12,
    rightW2 - 40,
    payload.deviceDonut.centerValue,
    payload.deviceDonut.centerCaption,
    payload.deviceDonut.items
  );
  cursorY += row2H + 22;

  // Row 3: Q1 Mode + Q3 Completion
  drawPanelCard(padX, cursorY, halfW, row3H, 'Câu 1 · Chế độ trải nghiệm');
  renderHorizontalBarsBlock(ctx, padX + 20, cursorY + 54, halfW - 40, payload.modeItems, 42);

  drawPanelCard(padX + halfW + colGap, cursorY, halfW, row3H, 'Câu 3 · Mức độ hoàn thành chốt kèo');
  renderHorizontalBarsBlock(
    ctx,
    padX + halfW + colGap + 20,
    cursorY + 54,
    halfW - 40,
    payload.completionItems,
    42
  );

  drawFooter(ctx, width, height, padX, payload.totalResponses, payload.filterSummary);
  triggerCanvasDownload(canvas, `chot-keo-bao-cao-khao-sat-tong-hop-${getTodayIso()}.png`);
}
