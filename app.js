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
});
