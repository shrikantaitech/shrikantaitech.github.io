/**
 * Lightweight, 100% offline-capable HiDPI Canvas & Chart.js Visualizations for ShrikantAI DentalDesk
 */
import Chart from './vendor/chart.esm.js';

const chartJsInstances = new WeakMap();

function getThemeColors() {
  const isDark = document.getElementById('app')?.getAttribute('data-theme') === 'dark';
  return {
    text: isDark ? '#CBD5E1' : '#475569',
    textStrong: isDark ? '#F8FAFC' : '#0F172A',
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
    surface: isDark ? '#0F172A' : '#FFFFFF',
    tooltipBg: isDark ? '#1E293B' : '#0F172A',
    primary: '#2563EB',
    accent: '#14B8A6',
    warning: '#F59E0B',
    danger: '#EF4444',
    muted: isDark ? '#475569' : '#CBD5E1'
  };
}

function setupCanvas(canvas) {
  if (!canvas || !canvas.parentElement) return null;
  const rect = canvas.parentElement.getBoundingClientRect();
  const width = Math.max(220, Math.floor(rect.width));
  const height = Math.max(180, Math.floor(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

/**
 * Renders a grouped bar + optional trend line chart.
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   labels: string[],
 *   primaryValues: number[],
 *   secondaryValues?: number[],
 *   primaryLabel: string,
 *   secondaryLabel?: string,
 *   primaryColor?: string,
 *   secondaryColor?: string
 * }} config
 */
export function drawGroupedBarChart(canvas, config) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { ctx, width, height } = setup;
  const theme = getThemeColors();

  const {
    labels = [],
    primaryValues = [],
    secondaryValues = [],
    primaryLabel = 'Series A',
    secondaryLabel = '',
    primaryColor = theme.primary,
    secondaryColor = theme.accent
  } = config;

  const padTop = 30;
  const padRight = 14;
  const padBottom = 34;
  const padLeft = 36;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const allVals = [...primaryValues, ...(secondaryValues || []), 4];
  const maxVal = Math.max(...allVals);
  const yMax = Math.ceil(maxVal / 4) * 4 || 4;

  // Legend top-left
  ctx.font = '600 12px "DM Sans", sans-serif';
  ctx.textBaseline = 'middle';
  let lx = padLeft;
  ctx.fillStyle = primaryColor;
  ctx.fillRect(lx, 8, 10, 10);
  ctx.fillStyle = theme.text;
  ctx.fillText(primaryLabel, lx + 15, 13);

  if (secondaryLabel && secondaryValues?.length) {
    lx += ctx.measureText(primaryLabel).width + 30;
    ctx.fillStyle = secondaryColor;
    ctx.fillRect(lx, 8, 10, 10);
    ctx.fillStyle = theme.text;
    ctx.fillText(secondaryLabel, lx + 15, 13);
  }

  // Horizontal grid lines & Y-axis labels
  const steps = 4;
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  for (let i = 0; i <= steps; i++) {
    const val = Math.round((yMax / steps) * i);
    const y = padTop + chartH - (chartH * i) / steps;
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();

    ctx.fillStyle = theme.text;
    ctx.fillText(String(val), padLeft - 8, y);
  }

  if (!labels.length) return;

  const groupW = chartW / labels.length;
  const hasSecondary = Boolean(secondaryValues && secondaryValues.length);
  const barW = Math.min(24, Math.max(8, hasSecondary ? groupW * 0.28 : groupW * 0.46));

  labels.forEach((lbl, idx) => {
    const centerX = padLeft + groupW * idx + groupW / 2;
    const v1 = primaryValues[idx] || 0;
    const h1 = (v1 / yMax) * chartH;
    const x1 = hasSecondary ? centerX - barW - 2 : centerX - barW / 2;
    const y1 = padTop + chartH - h1;

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.roundRect(x1, y1, barW, Math.max(0, h1), [4, 4, 0, 0]);
    ctx.fill();

    if (hasSecondary) {
      const v2 = secondaryValues[idx] || 0;
      const h2 = (v2 / yMax) * chartH;
      const x2 = centerX + 2;
      const y2 = padTop + chartH - h2;
      ctx.fillStyle = secondaryColor;
      ctx.beginPath();
      ctx.roundRect(x2, y2, barW, Math.max(0, h2), [4, 4, 0, 0]);
      ctx.fill();
    }

    // X-axis label
    ctx.fillStyle = theme.text;
    ctx.font = '500 11px "DM Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, centerX, height - 14);
  });
}

/**
 * Renders a crisp Donut Chart with inline tabular legend.
 * @param {HTMLCanvasElement} canvas
 * @param {{ segments: Array<{ label: string, value: number, color: string }> }} config
 */
export function drawDonutChart(canvas, config) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { ctx, width, height } = setup;
  const theme = getThemeColors();

  const segments = (config.segments || []).filter((s) => s.value > 0);
  const total = (config.segments || []).reduce((acc, s) => acc + s.value, 0);

  const isNarrow = width < 360;
  const radius = isNarrow ? Math.min(width * 0.24, height * 0.34) : Math.min(width * 0.22, height * 0.38);
  const cx = isNarrow ? width / 2 : Math.max(radius + 20, width * 0.3);
  const cy = isNarrow ? radius + 16 : height / 2;
  const innerRadius = radius * 0.62;

  if (total === 0) {
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = radius - innerRadius;
    ctx.beginPath();
    ctx.arc(cx, cy, (radius + innerRadius) / 2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    let startAngle = -Math.PI / 2;
    for (const seg of segments) {
      const slice = (seg.value / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + slice);
      ctx.arc(cx, cy, innerRadius, startAngle + slice, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();
      startAngle += slice;
    }
  }

  // Center figure
  ctx.fillStyle = theme.textStrong;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(total), cx, cy - 6);
  ctx.fillStyle = theme.text;
  ctx.font = '500 11px "DM Sans", sans-serif';
  ctx.fillText('Patients', cx, cy + 13);

  // Legend
  const allSegs = config.segments || [];
  if (isNarrow) {
    const cols = 2;
    const startY = cy + radius + 22;
    allSegs.forEach((seg, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const lx = 12 + col * (width / 2);
      const ly = startY + row * 20;
      ctx.fillStyle = seg.color;
      ctx.fillRect(lx, ly - 5, 9, 9);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.font = '500 12px "DM Sans", sans-serif';
      ctx.fillText(`${seg.label}: ${seg.value}`, lx + 14, ly);
    });
  } else {
    const lx = cx + radius + 28;
    const rowH = Math.min(26, (height - 24) / Math.max(1, allSegs.length));
    const startY = Math.max(20, (height - allSegs.length * rowH) / 2 + 8);
    allSegs.forEach((seg, idx) => {
      const ly = startY + idx * rowH;
      ctx.fillStyle = seg.color;
      ctx.fillRect(lx, ly - 5, 10, 10);

      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.font = '500 12px "DM Sans", sans-serif';
      ctx.fillText(seg.label, lx + 16, ly);

      ctx.fillStyle = theme.textStrong;
      ctx.textAlign = 'right';
      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillText(String(seg.value), width - 10, ly);
    });
  }
}

/**
 * Renders a clean horizontal bar chart for treatment breakdown or performance.
 * @param {HTMLCanvasElement} canvas
 * @param {{ items: Array<{ label: string, value: number, secondary?: number, color: string }> }} config
 */
export function drawHorizontalBarChart(canvas, config) {
  const setup = setupCanvas(canvas);
  if (!setup) return;
  const { ctx, width, height } = setup;
  const theme = getThemeColors();

  const items = config.items || [];
  if (!items.length) return;

  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const labelW = Math.min(165, Math.floor(width * 0.42));
  const rightPad = 40;
  const barAreaW = Math.max(60, width - labelW - rightPad - 12);
  const rowH = Math.min(34, (height - 16) / items.length);
  const barH = Math.min(14, Math.max(8, rowH * 0.46));

  items.forEach((item, idx) => {
    const cy = 14 + idx * rowH + rowH / 2;
    ctx.fillStyle = theme.text;
    ctx.font = '500 12px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    let label = item.label;
    while (ctx.measureText(label).width > labelW - 10 && label.length > 4) {
      label = label.slice(0, -2) + '…';
    }
    ctx.fillText(label, 4, cy);

    // Track
    ctx.fillStyle = theme.grid;
    ctx.beginPath();
    ctx.roundRect(labelW, cy - barH / 2, barAreaW, barH, 4);
    ctx.fill();

    // Fill
    const fillW = Math.max(item.value > 0 ? 4 : 0, (item.value / maxVal) * barAreaW);
    ctx.fillStyle = item.color || theme.primary;
    ctx.beginPath();
    ctx.roundRect(labelW, cy - barH / 2, fillW, barH, 4);
    ctx.fill();

    // Value
    ctx.fillStyle = theme.textStrong;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(item.value), width - 6, cy);
  });
}

/**
 * Renders the Recall Performance trend widget using Chart.js.
 * Visualizes conversion rate (%) trend line alongside completed vs actionable recall volume.
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   labels: string[],
 *   conversionRates: number[],
 *   completedCounts: number[],
 *   actionableCounts: number[]
 * }} config
 */
export function drawRecallPerformanceChart(canvas, config) {
  if (!canvas) return null;

  const existing = chartJsInstances.get(canvas) || Chart.getChart(canvas);
  if (existing) {
    existing.destroy();
  }

  const theme = getThemeColors();
  const labels = config.labels || [];
  const conversionRates = config.conversionRates || [];
  const completedCounts = config.completedCounts || [];
  const actionableCounts = config.actionableCounts || [];

  const maxVol = Math.max(4, ...actionableCounts, ...completedCounts);

  const instance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          type: 'line',
          label: 'Conversion Rate (%)',
          data: conversionRates,
          yAxisID: 'yRate',
          borderColor: '#14B8A6',
          backgroundColor: 'rgba(20, 184, 166, 0.14)',
          borderWidth: 2.5,
          pointBackgroundColor: '#14B8A6',
          pointBorderColor: theme.surface,
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          fill: true,
          tension: 0.35,
          order: 0
        },
        {
          type: 'bar',
          label: 'Completed Recalls',
          data: completedCounts,
          yAxisID: 'yCount',
          backgroundColor: 'rgba(37, 99, 235, 0.78)',
          borderRadius: 5,
          barPercentage: 0.55,
          categoryPercentage: 0.7,
          order: 1
        },
        {
          type: 'bar',
          label: 'Actionable Pool',
          data: actionableCounts,
          yAxisID: 'yCount',
          backgroundColor: theme.grid,
          borderColor: 'rgba(148, 163, 184, 0.35)',
          borderWidth: 1,
          borderRadius: 5,
          barPercentage: 0.55,
          categoryPercentage: 0.7,
          order: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 280 },
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          position: 'top',
          align: 'start',
          labels: {
            color: theme.text,
            usePointStyle: true,
            pointStyle: 'circle',
            boxWidth: 8,
            boxHeight: 8,
            padding: 16,
            font: {
              family: '"DM Sans", sans-serif',
              size: 12,
              weight: 600
            }
          }
        },
        tooltip: {
          backgroundColor: theme.tooltipBg,
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 12,
          cornerRadius: 8,
          callbacks: {
            afterBody: (items) => {
              const idx = items[0]?.dataIndex;
              if (idx === undefined) return '';
              const comp = completedCounts[idx] ?? 0;
              const act = actionableCounts[idx] ?? 0;
              return act > 0
                ? `Success Ratio: ${comp} converted of ${act} actionable`
                : 'No actionable recalls recorded in this interval';
            },
            label: (ctx) => {
              if (ctx.dataset.yAxisID === 'yRate') {
                return ` ${ctx.dataset.label}: ${ctx.parsed.y}%`;
              }
              return ` ${ctx.dataset.label}: ${ctx.parsed.y} patients`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: theme.text,
            font: {
              family: '"DM Sans", sans-serif',
              size: 11,
              weight: 500
            }
          }
        },
        yRate: {
          type: 'linear',
          position: 'left',
          min: 0,
          max: 100,
          grid: {
            color: theme.grid
          },
          border: { display: false },
          ticks: {
            stepSize: 25,
            color: '#14B8A6',
            font: {
              family: '"JetBrains Mono", monospace',
              size: 11,
              weight: 600
            },
            callback: (val) => `${val}%`
          }
        },
        yCount: {
          type: 'linear',
          position: 'right',
          min: 0,
          suggestedMax: Math.ceil(maxVol / 4) * 4,
          grid: {
            drawOnChartArea: false
          },
          border: { display: false },
          ticks: {
            precision: 0,
            color: theme.text,
            font: {
              family: '"JetBrains Mono", monospace',
              size: 11
            }
          }
        }
      }
    }
  });

  chartJsInstances.set(canvas, instance);
  return instance;
}

