// ============================================================
//  data.js  –  Simulated IoT electricity data + prediction
// ============================================================

const APPLIANCES = [
  { name: "AC",              wattage: 1500, color: "#6366f1" },
  { name: "Refrigerator",   wattage: 150,  color: "#22d3ee" },
  { name: "Washing Machine", wattage: 500,  color: "#f59e0b" },
  { name: "Fan",             wattage: 75,   color: "#34d399" },
  { name: "Lights",          wattage: 60,   color: "#fb923c" },
];

const RATE_PER_UNIT = 6; // ₹ per kWh

// ── helpers ──────────────────────────────────────────────────
function seededRand(seed) {
  // simple LCG so data is reproducible across refreshes
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) & 0xffffffff; return (s >>> 0) / 0xffffffff; };
}

function formatDate(d) {
  return d.toISOString().slice(0, 10);
}

// ── generate 30 days of raw records ─────────────────────────
function generateRawData() {
  const records = [];
  const today = new Date("2026-04-01");
  const rand = seededRand(42);

  for (let dayOffset = -29; dayOffset <= 0; dayOffset++) {
    const date = new Date(today);
    date.setDate(today.getDate() + dayOffset);
    const dateStr = formatDate(date);

    // slightly more usage on weekends
    const isWeekend = date.getDay() === 0 || date.getDay() === 6;
    const demandMultiplier = isWeekend ? 1.25 : 1.0;

    for (const appliance of APPLIANCES) {
      // hours run per day with some randomness
      let hours;
      if (appliance.name === "AC")              hours = (rand() * 6 + 4) * demandMultiplier;
      else if (appliance.name === "Refrigerator") hours = 22 + rand() * 2; // runs almost all day
      else if (appliance.name === "Washing Machine") hours = rand() < 0.4 ? rand() * 1.5 : 0;
      else if (appliance.name === "Fan")        hours = (rand() * 10 + 4) * demandMultiplier;
      else                                       hours = rand() * 8 + 3; // lights

      const units = parseFloat(((appliance.wattage * hours) / 1000).toFixed(3));
      if (units > 0) records.push({ date: dateStr, appliance: appliance.name, units });
    }
  }
  return records;
}

// ── aggregate per day ────────────────────────────────────────
function aggregateByDay(records) {
  const map = {};
  for (const r of records) {
    map[r.date] = (map[r.date] || 0) + r.units;
  }
  return Object.entries(map)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, units]) => ({ date, units: parseFloat(units.toFixed(3)) }));
}

// ── aggregate by appliance ───────────────────────────────────
function aggregateByAppliance(records) {
  const map = {};
  for (const r of records) {
    map[r.appliance] = (map[r.appliance] || 0) + r.units;
  }
  const total = Object.values(map).reduce((a, b) => a + b, 0);
  return APPLIANCES.map(a => ({
    name: a.name,
    color: a.color,
    units: parseFloat((map[a.name] || 0).toFixed(2)),
    pct: total > 0 ? parseFloat(((map[a.name] || 0) / total * 100).toFixed(1)) : 0,
  }));
}

// ── moving-average prediction ────────────────────────────────
function predictNextDays(dailyData, horizon = 7, window = 7) {
  const last = dailyData.slice(-window);
  const avg = last.reduce((s, d) => s + d.units, 0) / last.length;

  const lastDate = new Date(dailyData[dailyData.length - 1].date);
  const predictions = [];
  for (let i = 1; i <= horizon; i++) {
    const d = new Date(lastDate);
    d.setDate(lastDate.getDate() + i);
    // add tiny synthetic trend variation
    const noise = 0.9 + (((i * 7 + 13) * 1664525) & 0xff) / 0xff * 0.2;
    predictions.push({ date: formatDate(d), units: parseFloat((avg * noise).toFixed(3)) });
  }
  return predictions;
}

// ── summary ──────────────────────────────────────────────────
function computeSummary(dailyData) {
  const today = dailyData[dailyData.length - 1];
  const last7  = dailyData.slice(-7);
  const last30 = dailyData.slice(-30);

  const sum = arr => arr.reduce((s, d) => s + d.units, 0);

  return {
    todayUnits:   today ? parseFloat(today.units.toFixed(3)) : 0,
    weekUnits:    parseFloat(sum(last7).toFixed(2)),
    monthUnits:   parseFloat(sum(last30).toFixed(2)),
    todayBill:    parseFloat((today ? today.units * RATE_PER_UNIT : 0).toFixed(2)),
    weekBill:     parseFloat((sum(last7)  * RATE_PER_UNIT).toFixed(2)),
    monthBill:    parseFloat((sum(last30) * RATE_PER_UNIT).toFixed(2)),
    isHighUsage:  today && today.units > 12, // threshold for warning
  };
}

// ── public API ───────────────────────────────────────────────
const RAW_DATA   = generateRawData();
const DAILY_DATA = aggregateByDay(RAW_DATA);
const APPLIANCE_DATA = aggregateByAppliance(RAW_DATA);
const PREDICTION = predictNextDays(DAILY_DATA);
const SUMMARY    = computeSummary(DAILY_DATA);

// dynamic recommendations
function getRecommendations() {
  const tips = [];
  const sorted = [...APPLIANCE_DATA].sort((a, b) => b.units - a.units);
  const top = sorted[0];

  if (top.name === "AC")   tips.push({ icon: "❄️", text: "AC is your highest consumer. Set it to 24°C and avoid use during peak afternoon hours." });
  if (top.name === "Fan")  tips.push({ icon: "💨", text: "Fans running long hours – use ceiling fans efficiently and switch off when leaving the room." });
  if (top.name === "Lights") tips.push({ icon: "💡", text: "Lighting accounts for most usage. Switch to LED bulbs and use natural light in daytime." });

  const ac = APPLIANCE_DATA.find(a => a.name === "AC");
  if (ac && ac.pct > 40) tips.push({ icon: "🌡️", text: "AC usage is above 40% of total. Use smart scheduling to reduce runtime." });

  const washer = APPLIANCE_DATA.find(a => a.name === "Washing Machine");
  if (washer && washer.units > 0) tips.push({ icon: "🫧", text: "Run the washing machine with full loads and use cold-water cycles to save energy." });

  tips.push({ icon: "🔌", text: "Unplug chargers and appliances on standby – phantom loads can add up." });
  tips.push({ icon: "⏰", text: "Shift heavy appliance use (AC, washing machine) to off-peak hours (10PM–6AM)." });

  return tips.slice(0, 5);
}
