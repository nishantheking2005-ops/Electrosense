// ============================================================
//  app.js  –  Dashboard Logic & Chart Rendering
// ============================================================

// ── Theme ────────────────────────────────────────────────────
const themeToggle = document.getElementById('themeToggle');
let isDark = true;
themeToggle.addEventListener('click', () => {
  isDark = !isDark;
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  themeToggle.textContent = isDark ? '☀️' : '🌙';
  redrawAllCharts();
});

// ── Sidebar / Nav ─────────────────────────────────────────────
const hamburger = document.getElementById('hamburger');
const sidebar   = document.getElementById('sidebar');
const overlay   = document.getElementById('overlay');
hamburger.addEventListener('click', toggleSidebar);
overlay.addEventListener('click', toggleSidebar);
function toggleSidebar() {
  sidebar.classList.toggle('open');
  overlay.classList.toggle('active');
}

// Nav routing
const navItems = document.querySelectorAll('.nav-item');
const pages    = document.querySelectorAll('.page-content');
const topTitle = document.getElementById('topTitle');

navItems.forEach(item => {
  item.addEventListener('click', () => {
    const target = item.dataset.page;
    navItems.forEach(n => n.classList.remove('active'));
    item.classList.add('active');
    pages.forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + target).classList.add('active');
    topTitle.textContent = item.querySelector('.nav-label').textContent;
    if (window.innerWidth < 900) toggleSidebar();
  });
});

// ── Populate Summary Cards ────────────────────────────────────
function populateSummary() {
  const s = SUMMARY;
  document.getElementById('today-units').textContent = s.todayUnits + ' kWh';
  document.getElementById('week-units').textContent  = s.weekUnits  + ' kWh';
  document.getElementById('month-units').textContent = s.monthUnits + ' kWh';
  document.getElementById('today-bill').textContent  = '₹' + s.todayBill;
  document.getElementById('week-bill').textContent   = '₹' + s.weekBill;
  document.getElementById('month-bill').textContent  = '₹' + s.monthBill;

  const indicator = document.getElementById('usageIndicator');
  if (s.isHighUsage) {
    indicator.innerHTML = '<span class="badge-warning">⚠️ High usage today</span>';
  } else {
    indicator.innerHTML = '<span class="badge-ok">✅ Normal usage today</span>';
  }
}

// ── Populate Prediction Banner ────────────────────────────────
function populatePrediction() {
  const nextWeekUnits = PREDICTION.reduce((s, d) => s + d.units, 0);
  const nextMonthEst  = (SUMMARY.monthUnits / 30) * 30; // current month pace
  const predMonthBill = parseFloat(((SUMMARY.monthUnits + nextWeekUnits) * 0.5 * RATE_PER_UNIT * 4).toFixed(2)); // rough monthly

  document.getElementById('pred-week-units').textContent  = parseFloat(nextWeekUnits.toFixed(2)) + ' kWh';
  document.getElementById('pred-day-avg').textContent     = parseFloat((nextWeekUnits / 7).toFixed(2)) + ' kWh/day';
  document.getElementById('pred-month-bill').textContent  = '₹' + parseFloat((SUMMARY.monthUnits * RATE_PER_UNIT * (30 / DAILY_DATA.length)).toFixed(2));
  document.getElementById('pred-rate').textContent        = '₹6 / kWh';
}

// ── Appliance Section ─────────────────────────────────────────
const ICONS = { AC: '❄️', Refrigerator: '🧊', 'Washing Machine': '🫧', Fan: '💨', Lights: '💡' };

function populateAppliances() {
  const top = [...APPLIANCE_DATA].sort((a, b) => b.units - a.units)[0];

  // Cards
  const grid = document.getElementById('applianceGrid');
  grid.innerHTML = APPLIANCE_DATA.map(a => `
    <div class="appliance-card ${a.name === top.name ? 'highlight' : ''}">
      <div class="a-icon">${ICONS[a.name] || '🔌'}</div>
      <div class="a-name">${a.name}</div>
      <div class="a-units">${a.units} <small style="font-size:13px;font-weight:500;color:var(--text-muted)">kWh</small></div>
      <div class="a-pct">${a.pct}% of total</div>
      ${a.name === top.name ? '<span class="a-badge">🏆 Highest</span>' : ''}
    </div>
  `).join('');

  // Bar rows inside chart card
  const statList = document.getElementById('applianceStats');
  statList.innerHTML = APPLIANCE_DATA.map(a => `
    <div class="stat-row">
      <div class="stat-name">
        <span class="color-dot" style="background:${a.color}"></span>
        ${ICONS[a.name] || '🔌'} ${a.name}
      </div>
      <div class="stat-bar-wrap">
        <div class="stat-bar" style="width:${a.pct}%;background:${a.color}"></div>
      </div>
      <div class="stat-pct">${a.pct}%</div>
    </div>
  `).join('');
}

// ── Recommendations ───────────────────────────────────────────
function populateRecommendations() {
  const list = document.getElementById('recoList');
  list.innerHTML = getRecommendations().map(r => `
    <div class="reco-item">
      <div class="reco-icon">${r.icon}</div>
      <div class="reco-text">${r.text}</div>
    </div>
  `).join('');
}

// ── Chart.js helpers ──────────────────────────────────────────
function gridColor() { return isDark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; }
function tickColor()  { return isDark ? '#8b949e' : '#6b7280'; }

const chartDefaults = () => ({
  responsive: true, maintainAspectRatio: false,
  plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1f2937', titleColor: '#e6edf3', bodyColor: '#8b949e', borderColor: '#30363d', borderWidth: 1, padding: 12, cornerRadius: 10 } },
  scales: {
    x: { grid: { color: gridColor() }, ticks: { color: tickColor(), font: { size: 11 } } },
    y: { grid: { color: gridColor() }, ticks: { color: tickColor(), font: { size: 11 } } }
  }
});

// ── Daily Line Chart ──────────────────────────────────────────
let dailyChart = null;
let currentFilter = 7;

function buildDailyChart(days) {
  const historical = DAILY_DATA.slice(-days);
  const labels = [
    ...historical.map(d => d.date.slice(5)),
    ...PREDICTION.map(d => d.date.slice(5))
  ];
  const histValues = historical.map(d => d.units);
  const predValues = new Array(historical.length).fill(null).concat(PREDICTION.map(d => d.units));

  const cfg = {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Actual (kWh)',
          data: histValues,
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99,102,241,.12)',
          borderWidth: 2.5,
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: '#6366f1',
          fill: true,
          tension: 0.4,
        },
        {
          label: 'Predicted (kWh)',
          data: predValues,
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34,211,238,.08)',
          borderWidth: 2,
          borderDash: [6, 4],
          pointRadius: 3,
          pointHoverRadius: 6,
          pointBackgroundColor: '#22d3ee',
          fill: true,
          tension: 0.4,
        }
      ]
    },
    options: {
      ...chartDefaults(),
      plugins: {
        ...chartDefaults().plugins,
        legend: { display: false },
        tooltip: {
          ...chartDefaults().plugins.tooltip,
          callbacks: {
            label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(3)} kWh`
          }
        }
      },
      scales: {
        ...chartDefaults().scales,
        y: { ...chartDefaults().scales.y, title: { display: true, text: 'kWh', color: tickColor(), font: { size: 11 } } }
      }
    }
  };

  if (dailyChart) dailyChart.destroy();
  const ctx = document.getElementById('dailyChart').getContext('2d');
  dailyChart = new Chart(ctx, cfg);
}

document.getElementById('filter7').addEventListener('click', () => {
  currentFilter = 7;
  document.getElementById('filter7').classList.add('active');
  document.getElementById('filter30').classList.remove('active');
  buildDailyChart(7);
});
document.getElementById('filter30').addEventListener('click', () => {
  currentFilter = 30;
  document.getElementById('filter30').classList.add('active');
  document.getElementById('filter7').classList.remove('active');
  buildDailyChart(30);
});

// ── Appliance Bar Chart ───────────────────────────────────────
let applianceBarChart = null;
function buildApplianceBarChart() {
  if (applianceBarChart) applianceBarChart.destroy();
  const ctx = document.getElementById('applianceBarChart').getContext('2d');
  applianceBarChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: APPLIANCE_DATA.map(a => a.name),
      datasets: [{
        label: 'kWh (30 days)',
        data: APPLIANCE_DATA.map(a => a.units),
        backgroundColor: APPLIANCE_DATA.map(a => a.color + 'cc'),
        borderColor: APPLIANCE_DATA.map(a => a.color),
        borderWidth: 2,
        borderRadius: 8,
        borderSkipped: false,
      }]
    },
    options: {
      ...chartDefaults(),
      plugins: {
        ...chartDefaults().plugins,
        tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.parsed.y.toFixed(2)} kWh` } }
      },
      scales: {
        ...chartDefaults().scales,
        y: { ...chartDefaults().scales.y, title: { display: true, text: 'kWh', color: tickColor() } }
      }
    }
  });
}

// ── Appliance Pie Chart ───────────────────────────────────────
let appliancePieChart = null;
function buildAppliancePieChart() {
  if (appliancePieChart) appliancePieChart.destroy();
  const ctx = document.getElementById('appliancePieChart').getContext('2d');
  appliancePieChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: APPLIANCE_DATA.map(a => a.name),
      datasets: [{
        data: APPLIANCE_DATA.map(a => a.units),
        backgroundColor: APPLIANCE_DATA.map(a => a.color + 'cc'),
        borderColor: APPLIANCE_DATA.map(a => a.color),
        borderWidth: 2,
        hoverOffset: 10,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: { display: true, position: 'bottom', labels: { color: tickColor(), font: { size: 12 }, padding: 16, usePointStyle: true } },
        tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(2)} kWh (${APPLIANCE_DATA[ctx.dataIndex].pct}%)` } }
      }
    }
  });
}

// ── Prediction Line Chart ─────────────────────────────────────
let predChart = null;
function buildPredChart() {
  if (predChart) predChart.destroy();
  const historical = DAILY_DATA.slice(-14);
  const labels = [
    ...historical.map(d => d.date.slice(5)),
    ...PREDICTION.map(d => d.date.slice(5))
  ];
  const histValues = historical.map(d => d.units);
  const predValues = new Array(historical.length).fill(null).concat(PREDICTION.map(d => d.units));

  const ctx = document.getElementById('predChart').getContext('2d');
  predChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Historical (kWh)',
          data: histValues,
          borderColor: '#6366f1',
          borderWidth: 2.5,
          pointRadius: 3,
          pointBackgroundColor: '#6366f1',
          fill: false,
          tension: 0.4,
        },
        {
          label: 'Predicted (kWh)',
          data: predValues,
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34,211,238,.1)',
          borderWidth: 2.5,
          borderDash: [7, 5],
          pointRadius: 4,
          pointBackgroundColor: '#22d3ee',
          fill: true,
          tension: 0.4,
        }
      ]
    },
    options: {
      ...chartDefaults(),
      plugins: {
        ...chartDefaults().plugins,
        legend: { display: true, labels: { color: tickColor(), usePointStyle: true, font: { size: 12 } } },
        tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(3)} kWh` } }
      },
      scales: {
        ...chartDefaults().scales,
        y: { ...chartDefaults().scales.y, title: { display: true, text: 'kWh', color: tickColor() } }
      }
    }
  });
}

// ── Redraw all on theme change ────────────────────────────────
function redrawAllCharts() {
  buildDailyChart(currentFilter);
  buildApplianceBarChart();
  buildAppliancePieChart();
  buildPredChart();
}

// ── Simulated live update every 10s ──────────────────────────
function simulateLive() {
  const el = document.getElementById('liveTime');
  const update = () => el.textContent = new Date().toLocaleTimeString();
  update();
  setInterval(update, 1000);
}

// ── Init ──────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  populateSummary();
  populatePrediction();
  populateAppliances();
  populateRecommendations();
  buildDailyChart(7);
  buildApplianceBarChart();
  buildAppliancePieChart();
  buildPredChart();
  simulateLive();
  // New features
  initHeatmap();
  initCarbon();
  initGoals();
  initCalculator();
  initReport();
});

// ════════════════════════════════════════════════════════════
//  NEW FEATURES
// ════════════════════════════════════════════════════════════

// ── Shared constants ─────────────────────────────────────────
const CO2_FACTOR = 0.82; // kg CO2 per kWh (India avg)

// ── Hourly usage simulation (deterministic) ──────────────────
function generateHourlyData(days = 14) {
  const rand = seededRand(99);
  const result = [];
  const today = new Date("2026-04-01");
  for (let d = days - 1; d >= 0; d--) {
    const date = new Date(today);
    date.setDate(today.getDate() - d);
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const hours = [];
    for (let h = 0; h < 24; h++) {
      // Peak: morning 6-9, evening 18-23
      let base = 0.2;
      if (h >= 6 && h <= 9) base = isWeekend ? 0.7 : 0.55;
      else if (h >= 18 && h <= 22) base = 0.9;
      else if (h >= 23 || h <= 4) base = 0.1;
      const kwh = parseFloat((base + rand() * 0.3).toFixed(3));
      hours.push(kwh);
    }
    result.push({ date: date.toISOString().slice(0, 10), hours });
  }
  return result;
}

const HOURLY_DATA = generateHourlyData(14);

// ── Heatmap Rendering ─────────────────────────────────────────
function buildHeatmap(applianceFilter = 'all') {
  const container = document.getElementById('heatmapGrid');
  const days = HOURLY_DATA;
  const HOUR_LABELS = Array.from({ length: 24 }, (_, i) =>
    i === 0 ? '12a' : i < 12 ? i + 'a' : i === 12 ? '12p' : (i - 12) + 'p'
  );

  // Compute min/max for color scaling
  let allVals = days.flatMap(d => d.hours);
  const maxVal = Math.max(...allVals);

  // Column labels
  let html = '<div class="heatmap-col-labels">';
  HOUR_LABELS.forEach(l => { html += `<div class="heatmap-col-label">${l}</div>`; });
  html += '</div>';

  days.forEach(day => {
    const dayLabel = new Date(day.date + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    html += `<div class="heatmap-row"><div class="heatmap-row-label">${dayLabel}</div>`;
    day.hours.forEach((v, h) => {
      const intensity = maxVal > 0 ? v / maxVal : 0;
      const alpha = 0.08 + intensity * 0.92;
      const r = Math.round(99 + (230 - 99) * intensity);
      const g = Math.round(102 - 102 * intensity);
      const b = Math.round(241 - 200 * intensity);
      const bg = `rgba(${r},${g},${b},${alpha})`;
      html += `<div class="heatmap-cell" style="background:${bg};" title="${dayLabel} ${HOUR_LABELS[h]}: ${v} kWh"></div>`;
    });
    html += '</div>';
  });
  container.innerHTML = html;
}

// Peak hours bar chart
let peakHoursChart = null;
function buildPeakHoursChart() {
  if (peakHoursChart) peakHoursChart.destroy();
  const hourAvg = Array(24).fill(0);
  HOURLY_DATA.forEach(d => d.hours.forEach((v, h) => { hourAvg[h] += v; }));
  const n = HOURLY_DATA.length;
  const avgs = hourAvg.map(v => parseFloat((v / n).toFixed(3)));
  const labels = Array.from({ length: 24 }, (_, i) =>
    i === 0 ? '12a' : i < 12 ? i + 'a' : i === 12 ? '12p' : (i - 12) + 'p'
  );
  const bgColors = avgs.map(v => {
    const max = Math.max(...avgs);
    const ratio = v / max;
    return `rgba(99,102,241,${0.3 + ratio * 0.7})`;
  });
  const ctx = document.getElementById('peakHoursChart').getContext('2d');
  peakHoursChart = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Avg kWh', data: avgs, backgroundColor: bgColors, borderRadius: 4, borderSkipped: false }] },
    options: {
      ...chartDefaults(),
      plugins: { ...chartDefaults().plugins, tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.parsed.y} kWh avg` } } },
      scales: { ...chartDefaults().scales, y: { ...chartDefaults().scales.y, title: { display: true, text: 'kWh', color: tickColor() } } }
    }
  });
}

// Weekday vs Weekend chart
let weekdayWeekendChart = null;
function buildWeekdayWeekendChart() {
  if (weekdayWeekendChart) weekdayWeekendChart.destroy();
  let wdTotal = 0, wdCount = 0, weTotal = 0, weCount = 0;
  DAILY_DATA.forEach(d => {
    const day = new Date(d.date + 'T00:00:00').getDay();
    if (day === 0 || day === 6) { weTotal += d.units; weCount++; }
    else { wdTotal += d.units; wdCount++; }
  });
  const ctx = document.getElementById('weekdayWeekendChart').getContext('2d');
  weekdayWeekendChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Weekdays', 'Weekends'],
      datasets: [{
        label: 'Avg kWh/day',
        data: [parseFloat((wdTotal / Math.max(wdCount, 1)).toFixed(2)), parseFloat((weTotal / Math.max(weCount, 1)).toFixed(2))],
        backgroundColor: ['rgba(99,102,241,.75)', 'rgba(245,158,11,.75)'],
        borderColor: ['#6366f1', '#f59e0b'], borderWidth: 2, borderRadius: 10, borderSkipped: false,
      }]
    },
    options: {
      ...chartDefaults(),
      plugins: { ...chartDefaults().plugins, tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.parsed.y} kWh avg/day` } } },
      scales: { ...chartDefaults().scales, y: { ...chartDefaults().scales.y, title: { display: true, text: 'kWh', color: tickColor() } } }
    }
  });
}

function initHeatmap() {
  buildHeatmap();
  buildPeakHoursChart();
  buildWeekdayWeekendChart();
  document.getElementById('heatmap-appliance-select').addEventListener('change', function() {
    buildHeatmap(this.value);
  });
}

// ── Carbon Footprint ─────────────────────────────────────────
let carbonLineChart = null, carbonPieChart = null;
function initCarbon() {
  const monthKwh = SUMMARY.monthUnits;
  const todayKwh = SUMMARY.todayUnits;
  document.getElementById('co2-monthly').textContent = parseFloat((monthKwh * CO2_FACTOR).toFixed(1)) + ' kg';
  document.getElementById('co2-trees').textContent = Math.ceil((monthKwh * CO2_FACTOR * 12) / 21.77);
  document.getElementById('co2-daily').textContent = parseFloat((todayKwh * CO2_FACTOR).toFixed(2)) + ' kg';

  // Line chart
  if (carbonLineChart) carbonLineChart.destroy();
  const ctx1 = document.getElementById('carbonLineChart').getContext('2d');
  carbonLineChart = new Chart(ctx1, {
    type: 'line',
    data: {
      labels: DAILY_DATA.slice(-30).map(d => d.date.slice(5)),
      datasets: [{
        label: 'kg CO₂',
        data: DAILY_DATA.slice(-30).map(d => parseFloat((d.units * CO2_FACTOR).toFixed(3))),
        borderColor: '#34d399', backgroundColor: 'rgba(52,211,153,.12)',
        borderWidth: 2.5, fill: true, tension: 0.4, pointRadius: 2, pointHoverRadius: 5,
        pointBackgroundColor: '#34d399'
      }]
    },
    options: {
      ...chartDefaults(),
      plugins: { ...chartDefaults().plugins, legend: { display: false }, tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.parsed.y} kg CO₂` } } },
      scales: { ...chartDefaults().scales, y: { ...chartDefaults().scales.y, title: { display: true, text: 'kg CO₂', color: tickColor() } } }
    }
  });

  // Pie chart
  if (carbonPieChart) carbonPieChart.destroy();
  const ctx2 = document.getElementById('carbonPieChart').getContext('2d');
  carbonPieChart = new Chart(ctx2, {
    type: 'doughnut',
    data: {
      labels: APPLIANCE_DATA.map(a => a.name),
      datasets: [{
        data: APPLIANCE_DATA.map(a => parseFloat((a.units * CO2_FACTOR).toFixed(2))),
        backgroundColor: APPLIANCE_DATA.map(a => a.color + 'cc'),
        borderColor: APPLIANCE_DATA.map(a => a.color),
        borderWidth: 2, hoverOffset: 10
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '60%',
      plugins: {
        legend: { display: true, position: 'bottom', labels: { color: tickColor(), font: { size: 12 }, padding: 14, usePointStyle: true } },
        tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(2)} kg CO₂` } }
      }
    }
  });

  // Tips
  const tips = [
    { icon: '🌞', text: 'Switch to solar or green energy tariffs to cut your carbon footprint by up to 90%.' },
    { icon: '❄️', text: 'Set AC to 24°C — each degree lower increases energy use and CO₂ by ~6%.' },
    { icon: '💡', text: 'Replace halogen bulbs with LED — LEDs emit ~80% less CO₂ for the same light output.' },
    { icon: '🔌', text: 'Eliminate standby power — devices on standby can account for 10% of home emissions.' },
    { icon: '🌿', text: `Your monthly footprint is ${parseFloat((monthKwh * CO2_FACTOR).toFixed(1))} kg CO₂. Plant ${Math.ceil((monthKwh * CO2_FACTOR * 12) / 21.77)} trees annually to offset it.` },
  ];
  document.getElementById('carbonTips').innerHTML = tips.map(t =>
    `<div class="reco-item"><div class="reco-icon">${t.icon}</div><div class="reco-text">${t.text}</div></div>`
  ).join('');
}

// ── Goals & Alerts ────────────────────────────────────────────
let savedGoalKwh = null, savedBudget = null;
let goalsBarChart = null;

function buildGoalsBarChart(dailyLimit) {
  if (goalsBarChart) goalsBarChart.destroy();
  const ctx = document.getElementById('goalsBarChart').getContext('2d');
  const recent = DAILY_DATA.slice(-14);
  const colors = recent.map(d => d.units > dailyLimit ? 'rgba(248,113,113,.85)' : 'rgba(99,102,241,.75)');
  const borderColors = recent.map(d => d.units > dailyLimit ? '#f87171' : '#6366f1');
  goalsBarChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: recent.map(d => d.date.slice(5)),
      datasets: [
        {
          label: 'Actual (kWh)',
          data: recent.map(d => d.units),
          backgroundColor: colors, borderColor: borderColors, borderWidth: 2, borderRadius: 6, borderSkipped: false,
        },
        {
          label: 'Daily Limit',
          data: new Array(recent.length).fill(dailyLimit),
          type: 'line', borderColor: '#f59e0b', borderDash: [6, 4],
          borderWidth: 2.5, pointRadius: 0, fill: false,
        }
      ]
    },
    options: {
      ...chartDefaults(),
      plugins: {
        ...chartDefaults().plugins,
        legend: { display: true, labels: { color: tickColor(), usePointStyle: true, font: { size: 12 } } },
        tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(3)} kWh` } }
      },
      scales: { ...chartDefaults().scales, y: { ...chartDefaults().scales.y, title: { display: true, text: 'kWh', color: tickColor() } } }
    }
  });
}

function renderGoalProgress() {
  const section = document.getElementById('goalProgressSection');
  if (!savedGoalKwh && !savedBudget) {
    section.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);font-size:14px;">Set a goal above to see your progress here.</div>';
    buildGoalsBarChart(10); // default
    return;
  }
  let html = '';
  if (savedGoalKwh) {
    const used = SUMMARY.monthUnits;
    const pct = Math.min((used / savedGoalKwh) * 100, 100);
    const cls = pct < 70 ? 'goal-status-ok' : pct < 90 ? 'goal-status-warn' : 'goal-status-over';
    const status = pct < 70 ? '✅ On Track' : pct < 90 ? '⚠️ Getting Close' : '🔴 Goal Exceeded';
    html += `<div class="goal-progress-wrap" style="margin-bottom:20px;">
      <div class="goal-progress-label"><span>Monthly kWh: ${used} / ${savedGoalKwh} kWh</span><span>${status}</span></div>
      <div class="goal-progress-bar-wrap"><div class="goal-progress-bar ${cls}" style="width:${pct}%"></div></div>
      <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">${pct.toFixed(1)}% of goal used</div>
    </div>`;
    buildGoalsBarChart(parseFloat((savedGoalKwh / 30).toFixed(3)));
  }
  if (savedBudget) {
    const used = SUMMARY.monthBill;
    const pct = Math.min((used / savedBudget) * 100, 100);
    const cls = pct < 70 ? 'goal-status-ok' : pct < 90 ? 'goal-status-warn' : 'goal-status-over';
    const status = pct < 70 ? '✅ Within Budget' : pct < 90 ? '⚠️ Approaching Limit' : '🔴 Budget Exceeded';
    html += `<div class="goal-progress-wrap">
      <div class="goal-progress-label"><span>Monthly Bill: ₹${used} / ₹${savedBudget}</span><span>${status}</span></div>
      <div class="goal-progress-bar-wrap"><div class="goal-progress-bar ${cls}" style="width:${pct}%"></div></div>
      <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">${pct.toFixed(1)}% of budget used</div>
    </div>`;
  }
  section.innerHTML = html || '<div style="text-align:center;padding:20px;color:var(--text-muted);">Set a goal to see progress.</div>';
}

function initGoals() {
  renderGoalProgress();
  buildGoalsBarChart(10);
  document.getElementById('setGoalBtn').addEventListener('click', () => {
    const v = parseFloat(document.getElementById('goalKwh').value);
    if (!v || v <= 0) { document.getElementById('goalResult').innerHTML = '<div style="color:var(--danger);font-size:13px;">Please enter a valid kWh value.</div>'; return; }
    savedGoalKwh = v;
    document.getElementById('goalResult').innerHTML = `<div class="badge-ok">✅ Goal set: ${v} kWh/month</div>`;
    renderGoalProgress();
  });
  document.getElementById('setBudgetBtn').addEventListener('click', () => {
    const v = parseFloat(document.getElementById('goalBudget').value);
    if (!v || v <= 0) { document.getElementById('budgetResult').innerHTML = '<div style="color:var(--danger);font-size:13px;">Please enter a valid amount.</div>'; return; }
    savedBudget = v;
    document.getElementById('budgetResult').innerHTML = `<div class="badge-ok">✅ Budget alert set: ₹${v}/month</div>`;
    renderGoalProgress();
  });
}

// ── Cost Calculator ───────────────────────────────────────────
let calcBarChart = null;

function buildCalcBarChart() {
  if (calcBarChart) calcBarChart.destroy();
  const ctx = document.getElementById('calcBarChart').getContext('2d');
  const monthlyCosts = APPLIANCE_DATA.map(a => parseFloat((a.units * RATE_PER_UNIT).toFixed(2)));
  calcBarChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: APPLIANCE_DATA.map(a => a.name),
      datasets: [{
        label: '₹ / month',
        data: monthlyCosts,
        backgroundColor: APPLIANCE_DATA.map(a => a.color + 'bb'),
        borderColor: APPLIANCE_DATA.map(a => a.color),
        borderWidth: 2, borderRadius: 8, borderSkipped: false
      }]
    },
    options: {
      ...chartDefaults(),
      plugins: { ...chartDefaults().plugins, tooltip: { ...chartDefaults().plugins.tooltip, callbacks: { label: ctx => ` ₹${ctx.parsed.y}` } } },
      scales: { ...chartDefaults().scales, y: { ...chartDefaults().scales.y, title: { display: true, text: '₹', color: tickColor() } } }
    }
  });
}

function initCalculator() {
  // Existing appliance list
  const listEl = document.getElementById('calcAppliances');
  listEl.innerHTML = APPLIANCE_DATA.map(a => `
    <div class="calc-appliance-row">
      <span>${ICONS[a.name] || '🔌'} ${a.name}</span>
      <span style="font-weight:700;color:var(--accent2);">₹${parseFloat((a.units * RATE_PER_UNIT).toFixed(2))}/mo</span>
    </div>
  `).join('');

  // Full table
  const tableEl = document.getElementById('calcTable');
  const rows = APPLIANCE_DATA.map(a => {
    const perHour = parseFloat(((APPLIANCES.find(x => x.name === a.name)?.wattage || 0) / 1000 * RATE_PER_UNIT).toFixed(4));
    const perDay  = parseFloat((a.units / 30 * RATE_PER_UNIT).toFixed(2));
    const perMonth = parseFloat((a.units * RATE_PER_UNIT).toFixed(2));
    const perYear  = parseFloat((a.units * RATE_PER_UNIT * 12).toFixed(2));
    return `<tr>
      <td>${ICONS[a.name] || '🔌'} ${a.name}</td>
      <td>₹${perHour}</td><td>₹${perDay}</td>
      <td style="color:var(--accent2);font-weight:700;">₹${perMonth}</td>
      <td style="color:var(--warning);font-weight:700;">₹${perYear}</td>
    </tr>`;
  });
  tableEl.innerHTML = `<table class="cost-table">
    <thead><tr><th>Appliance</th><th>Per Hour</th><th>Per Day</th><th>Per Month</th><th>Per Year</th></tr></thead>
    <tbody>${rows.join('')}</tbody>
  </table>`;

  buildCalcBarChart();

  document.getElementById('calcBtn').addEventListener('click', () => {
    const name  = document.getElementById('calcName').value || 'Custom Appliance';
    const watts = parseFloat(document.getElementById('calcWatts').value);
    const hours = parseFloat(document.getElementById('calcHours').value);
    const days  = parseFloat(document.getElementById('calcDays').value) || 30;
    const rate  = parseFloat(document.getElementById('calcRate').value) || RATE_PER_UNIT;
    if (!watts || !hours) { document.getElementById('calcResult').innerHTML = '<div style="color:var(--danger);font-size:13px;">Please enter wattage and hours.</div>'; return; }
    const kwhDay   = parseFloat(((watts / 1000) * hours).toFixed(3));
    const kwhMonth = parseFloat((kwhDay * days).toFixed(2));
    const costDay  = parseFloat((kwhDay * rate).toFixed(2));
    const costMonth= parseFloat((kwhMonth * rate).toFixed(2));
    const costYear = parseFloat((costMonth * 12).toFixed(2));
    document.getElementById('calcResult').innerHTML = `
      <div class="calc-result-box">
        <div class="calc-r-title">Results for: <strong>${name}</strong></div>
        <div class="calc-result-grid">
          <div class="calc-result-item"><div class="c-label">Per Day</div><div class="c-value">₹${costDay}</div><div style="font-size:11px;color:var(--text-muted);">${kwhDay} kWh</div></div>
          <div class="calc-result-item"><div class="c-label">Per Month</div><div class="c-value">₹${costMonth}</div><div style="font-size:11px;color:var(--text-muted);">${kwhMonth} kWh</div></div>
          <div class="calc-result-item"><div class="c-label">Per Year</div><div class="c-value" style="color:var(--warning);">₹${costYear}</div></div>
          <div class="calc-result-item"><div class="c-label">CO₂/month</div><div class="c-value" style="color:var(--success);">${parseFloat((kwhMonth * CO2_FACTOR).toFixed(2))} kg</div></div>
        </div>
      </div>`;
  });
}

// ── Export Report ─────────────────────────────────────────────
function generateReportText() {
  const now = new Date().toLocaleString('en-IN');
  const nextWeekKwh = parseFloat(PREDICTION.reduce((s, d) => s + d.units, 0).toFixed(2));
  let txt = `ELECTROSENSE — ENERGY REPORT\nGenerated: ${now}\n${'='.repeat(44)}\n\n`;
  txt += `SUMMARY\n${'-'.repeat(44)}\n`;
  txt += `Today's Usage    : ${SUMMARY.todayUnits} kWh  (₹${SUMMARY.todayBill})\n`;
  txt += `This Week        : ${SUMMARY.weekUnits} kWh  (₹${SUMMARY.weekBill})\n`;
  txt += `This Month       : ${SUMMARY.monthUnits} kWh (₹${SUMMARY.monthBill})\n`;
  txt += `CO₂ This Month   : ${parseFloat((SUMMARY.monthUnits * CO2_FACTOR).toFixed(2))} kg\n`;
  txt += `Rate Applied     : ₹${RATE_PER_UNIT}/kWh\n\n`;
  txt += `PREDICTION (Next 7 Days)\n${'-'.repeat(44)}\n`;
  PREDICTION.forEach(p => { txt += `  ${p.date}  :  ${p.units} kWh\n`; });
  txt += `Total Predicted  : ${nextWeekKwh} kWh  (₹${parseFloat((nextWeekKwh * RATE_PER_UNIT).toFixed(2))})\n\n`;
  txt += `APPLIANCE BREAKDOWN (30 Days)\n${'-'.repeat(44)}\n`;
  APPLIANCE_DATA.forEach(a => {
    txt += `  ${a.name.padEnd(18)}: ${String(a.units).padStart(7)} kWh  (${a.pct}%)  ₹${parseFloat((a.units * RATE_PER_UNIT).toFixed(2))}\n`;
  });
  txt += `\nDAILY CONSUMPTION LOG (Last 30 Days)\n${'-'.repeat(44)}\n`;
  DAILY_DATA.slice(-30).forEach(d => { txt += `  ${d.date}  :  ${d.units} kWh\n`; });
  txt += `\n${'='.repeat(44)}\nElectroSense — IoT & ML Smart Energy Dashboard\n`;
  return txt;
}

function initReport() {
  const reportText = generateReportText();
  const preview = document.getElementById('reportPreview');
  preview.innerHTML = reportText
    .replace(/^(.+REPORT.*)$/m, '<h3>$1</h3>')
    .replace(/={10,}/g, '<hr>')
    .replace(/\n/g, '<br>');

  document.getElementById('exportCSV').addEventListener('click', () => {
    let csv = 'Date,kWh,Bill (INR),CO2 (kg)\n';
    DAILY_DATA.slice(-30).forEach(d => {
      csv += `${d.date},${d.units},${parseFloat((d.units * RATE_PER_UNIT).toFixed(2))},${parseFloat((d.units * CO2_FACTOR).toFixed(3))}\n`;
    });
    downloadFile('electrosense_daily_data.csv', csv, 'text/csv');
    showExportMsg('✅ CSV downloaded!');
  });

  document.getElementById('exportJSON').addEventListener('click', () => {
    const data = { summary: SUMMARY, daily: DAILY_DATA, appliances: APPLIANCE_DATA, prediction: PREDICTION, ratePerUnit: RATE_PER_UNIT };
    downloadFile('electrosense_full_data.json', JSON.stringify(data, null, 2), 'application/json');
    showExportMsg('✅ JSON downloaded!');
  });

  document.getElementById('exportTXT').addEventListener('click', () => {
    downloadFile('electrosense_report.txt', generateReportText(), 'text/plain');
    showExportMsg('✅ Report downloaded!');
  });

  document.getElementById('printReport').addEventListener('click', () => { window.print(); });
}

function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function showExportMsg(msg) {
  const el = document.getElementById('exportMsg');
  el.innerHTML = `<div class="export-success">${msg}</div>`;
  setTimeout(() => { el.innerHTML = ''; }, 3000);
}

// ── Extend redrawAllCharts ─────────────────────────────────────
const _origRedraw = redrawAllCharts;
redrawAllCharts = function() {
  _origRedraw();
  buildPeakHoursChart();
  buildWeekdayWeekendChart();
  buildGoalsBarChart(savedGoalKwh ? savedGoalKwh / 30 : 10);
  buildCalcBarChart();
  if (carbonLineChart) initCarbon();
};

// ── New features are initialized from the existing DOMContentLoaded block below ──
// (functions are called at end of original init in extended block)
