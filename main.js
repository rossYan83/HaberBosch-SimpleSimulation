const els = {
  temperature: document.getElementById("temperature"),
  tempDisplay: document.getElementById("temperature-display"),
  pressure: document.getElementById("pressure"),
  pressureDisplay: document.getElementById("pressure-display"),
  catalyst: document.getElementById("catalyst"),
  catalystDisplay: document.getElementById("catalyst-display"),
  recycling : document.getElementById("recycle"),
  recyclingDisplay : document.getElementById("recycle-display"),
  nitrogenFeed: document.getElementById("nitrogen-feed"),
  hydrogenFeed: document.getElementById("hydrogen-feed"),
  volume: document.getElementById("volume"),
  ratioHint: document.getElementById("ratio-hint"),
  runBtn: document.getElementById("run-btn"),
  statusDot: document.getElementById("status-dot"),
  statusText: document.getElementById("status-text"),
}

function bindSlider(slider, display, unit) {
  const update = () => {
    display.textContent = slider.value + (unit ? `` + unit: `%`);
  };
  slider.addEventListener("input", update);
  update();
}

bindSlider(els.temperature, els.tempDisplay, "°C");
bindSlider(els.pressure, els.pressureDisplay, "atm");
bindSlider(els.catalyst, els.catalystDisplay, null);
bindSlider(els.recycling, els.recyclingDisplay, null);

function updateRatioHint(){
  const n2 = (els.nitrogenFeed.value) || 0;
  const h2 = (els.hydrogenFeed.value) || 0;
  if(n2 <= 0 || h2 <= 0){
    els.ratioHint.textContent = "Enter feed rates to see the N2:H2 ratio.";
    els.ratioHint.style.color = "black";
    return;
  }
  const ratio = (h2 / n2).toFixed(2);
  const deviation = Math.abs(ratio - 3).toFixed(2);
  if(deviation < 0.1){
    els.ratioHint.textContent = `Optimal ratio! N2:H2 = ${ratio}`;
    els.ratioHint.style.color = "green";
  } else if(deviation < 0.5){
    els.ratioHint.textContent = `Close to optimal. N2:H2 = ${ratio}`;
    els.ratioHint.style.color = "orange";
  } else {
    els.ratioHint.textContent = `Suboptimal ratio. N2:H2 = ${ratio}`;
    els.ratioHint.style.color = "red";
  }
}

els.nitrogenFeed.addEventListener("input", updateRatioHint);
els.hydrogenFeed.addEventListener("input", updateRatioHint);
updateRatioHint();

function calculateYield(T, P, cat, n2, h2, recyclePercent, volume){

  if(n2 <= 0 || h2 <= 0){
    return 0;
  }

  const T_K = T + 273.15; // Convert to Kelvin
  const T_ref = 773.15

  //equilibrium constant 
  const K_eq = Math.exp(9500/T_K -4.5);
  const equilConversion = 1 / (1 + (1/K_eq) * (h2/n2)**3);

  const Ea = 100000;
  const R = 8.314;
  const kineticFactor = Math.exp(-Ea/(R*T_K))/Math.exp(-Ea/(R*T_ref));

  const pressureFactor = Math.pow(P / 200, 0.6);

  const catFactor = 0.3 + 0.7 * (cat / 100);

  const molarVolume = R * T_K / (P * 101325); // m^3/mol
  const volumetricFlow = (n2 + h2) * molarVolume; // m^3/s
  const residenceTime = volume/Math.max(volumetricFlow, 1e-6); // s
  const tauFactor = 1 - Math.exp(-residenceTime / 0.5); // 10s is a characteristic time

  const kineticConversion = Math.min(kineticFactor * pressureFactor * catFactor * tauFactor, 1);
  const overallConversion = Math.min(kineticConversion, equilConversion);

  const effectiveConversion = Math.min(overallConversion * (1 + recyclePercent/100), 1);

  const limitingFactor = Math.min(n2, h2 / 3);

  const n2Reacted = limitingFactor * effectiveConversion;
  const nh3Produced = n2Reacted * 2; // 2 mol NH3 per mol N2
  const n2Remaining = n2 - n2Reacted;
  const h2Remaining = h2 - n2Reacted * 3;

  const stoichiometricRatio = h2 / (n2 * 3);
  const stoichiometricFactor = stoichiometricRatio < 1 ? stoichiometricRatio : 1;
  const reactorEfficiency = effectiveConversion * stoichiometricFactor * catFactor;
  
  const compressionEnergy = 0.5 * Math.log(P / 50 + 1) * 20;
  const activationEnergy = (Ea / 1000) * (1 - catFactor * 0.5);
  const energyConsumption = compressionEnergy + activationEnergy / 10;

  return {
    conversion: +(effectiveConversion * 100).toFixed(1),
    nh3Produced: +nh3Produced.toFixed(1),
    reactorEfficiency: +(reactorEfficiency * 100).toFixed(1),
    n2Remaining: +n2Remaining.toFixed(1),
    h2Remaining: +h2Remaining.toFixed(1),
    energyConsumption: +energyConsumption.toFixed(1)
  };
}

function setOutput(id, value) {
  document.getElementById(id).textContent = value !== null ? value : '—';
}

function setStatus(cls, msg) {
  els.statusDot.className = 'status-dot' + (cls ? ' ' + cls : '');
  els.statusText.textContent = msg;
}

// ── Run simulation ────────────────────────────────────────────
function runSimulation() {
  const T   = parseFloat(els.temperature.value);
  const P   = parseFloat(els.pressure.value);
  const cat = parseFloat(els.catalyst.value);
  const n2  = parseFloat(els.nitrogenFeed.value);
  const h2  = parseFloat(els.hydrogenFeed.value);
  const rec = parseFloat(els.recycling.value);
  const vol = parseFloat(els.volume.value);

  if (isNaN(n2) || n2 <= 0 || isNaN(h2) || h2 <= 0) {
    setStatus('error', 'Invalid feed rates');
    return;
  }
  if (isNaN(vol) || vol <= 0) {
    setStatus('error', 'Invalid reactor volume');
    return;
  }

  const result = calculateYield(T, P, cat, n2, h2, rec, vol);

  if (!result) {
    setStatus('error', 'Calculation failed — check inputs');
    return;
  }

  setOutput('ammonia-out',    result.nh3Produced);
  setOutput('conversion-out', result.conversion);
  setOutput('efficiency-out', result.reactorEfficiency);
  setOutput('n2-out',         result.n2Remaining);
  setOutput('h2-out',         result.h2Remaining);
  setOutput('energy-out',     result.energyConsumption);
  setStatus('active', `T=${T}°C  P=${P} atm  cat=${cat}%`);

  // Stage 6: update charts with current other-parameter values
  updateCharts(T, P, cat, n2, h2, rec, vol);
}

// ── Stage 5: Wire ALL inputs to live-update ───────────────────
// Every slider and number input triggers runSimulation instantly.
// No button press needed (button still works too).
const allInputs = document.querySelectorAll('input[type="range"], input[type="number"]');
allInputs.forEach(input => input.addEventListener('input', runSimulation));

els.runBtn.addEventListener('click', runSimulation);

// ── Stage 6: Charts ───────────────────────────────────────────

// Shared Chart.js defaults
Chart.defaults.font.family = 'system-ui, -apple-system, sans-serif';
Chart.defaults.font.size   = 10;
Chart.defaults.color       = '#999';

function makeChartConfig(label, xLabel, color, xData, yData) {
  return {
    type: 'line',
    data: {
      labels: xData,
      datasets: [{
        label,
        data: yData,
        borderColor: color,
        backgroundColor: color + '14',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: color,
        pointHoverBorderColor: '#fff',
        pointHoverBorderWidth: 2,
        fill: true,
        tension: 0.45,
      }]
    },
    options: {
      responsive: true,
      animation: { duration: 180, easing: 'easeOutQuart' },
      layout: { padding: { top: 4, right: 4, bottom: 0, left: 0 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1a1a1a',
          titleColor: '#fff',
          bodyColor: '#ccc',
          padding: 8,
          cornerRadius: 6,
          displayColors: false,
          callbacks: {
            title: ctx => `${xLabel}: ${ctx[0].label}`,
            label: ctx => `Conversion: ${ctx.parsed.y.toFixed(1)}%`
          }
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: xLabel,
            color: '#aaa',
            font: { size: 10 },
            padding: { top: 6 }
          },
          grid: { color: '#f4f4f4', drawBorder: false },
          border: { display: false },
          ticks: { maxTicksLimit: 5, color: '#bbb' }
        },
        y: {
          title: {
            display: true,
            text: 'Conversion (%)',
            color: '#aaa',
            font: { size: 10 }
          },
          min: 0,
          max: 100,
          grid: { color: '#f4f4f4', drawBorder: false },
          border: { display: false },
          ticks: {
            color: '#bbb',
            maxTicksLimit: 5,
            callback: v => v + '%'
          }
        }
      }
    }
  };
}

// Generate an array of evenly-spaced numbers
function range(start, end, steps) {
  const out = [];
  const step = (end - start) / (steps - 1);
  for (let i = 0; i < steps; i++) out.push(+(start + i * step).toFixed(1));
  return out;
}

// Build initial data (defaults: T=450, P=200, cat=75, n2=100, h2=300, rec=25, vol=50)
const temps     = range(300, 600, 60);
const pressures = range(50, 350, 60);
const catalysts = range(0, 100, 50);

function yieldSeries(paramFn) {
  // paramFn(val) returns [T, P, cat, n2, h2, rec, vol]
  return paramFn.map(args => {
    const r = calculateYield(...args);
    return r ? r.conversion : 0;
  });
}

// Chart: Yield vs Temperature (vary T, fix others at defaults)
const tempArgs = temps.map(t => [t, 200, 75, 100, 300, 25, 50]);
const chartTemp = new Chart(
  document.getElementById('chart-temp'),
  makeChartConfig('Conversion %', 'Temperature (°C)', '#2563eb', temps, yieldSeries(tempArgs))
);

// Chart: Yield vs Pressure
const pressArgs = pressures.map(p => [450, p, 75, 100, 300, 25, 50]);
const chartPressure = new Chart(
  document.getElementById('chart-pressure'),
  makeChartConfig('Conversion %', 'Pressure (atm)', '#16a34a', pressures, yieldSeries(pressArgs))
);

// Chart: Yield vs Catalyst
const catArgs = catalysts.map(c => [450, 200, c, 100, 300, 25, 50]);
const chartCatalyst = new Chart(
  document.getElementById('chart-catalyst'),
  makeChartConfig('Conversion %', 'Catalyst Efficiency (%)', '#d97706', catalysts, yieldSeries(catArgs))
);

// ── Update charts when inputs change ─────────────────────────
// Each chart sweeps its own axis using the current values of all other inputs.
function updateCharts(T, P, cat, n2, h2, rec, vol) {
  // Temperature chart: sweep T, fix P/cat/etc at current values
  chartTemp.data.datasets[0].data = temps.map(t => {
    const r = calculateYield(t, P, cat, n2, h2, rec, vol);
    return r ? r.conversion : 0;
  });
  // Mark current T with a vertical feel — update label ticks and add annotation via point
  chartTemp.data.datasets[0].pointRadius = temps.map(t => Math.abs(t - T) < 3 ? 5 : 0);
  chartTemp.update();

  // Pressure chart: sweep P
  chartPressure.data.datasets[0].data = pressures.map(p => {
    const r = calculateYield(T, p, cat, n2, h2, rec, vol);
    return r ? r.conversion : 0;
  });
  chartPressure.data.datasets[0].pointRadius = pressures.map(p => Math.abs(p - P) < 4 ? 5 : 0);
  chartPressure.update();

  // Catalyst chart: sweep cat
  chartCatalyst.data.datasets[0].data = catalysts.map(c => {
    const r = calculateYield(T, P, c, n2, h2, rec, vol);
    return r ? r.conversion : 0;
  });
  chartCatalyst.data.datasets[0].pointRadius = catalysts.map(c => Math.abs(c - cat) < 3 ? 5 : 0);
  chartCatalyst.update();
}

// ── Run on load ───────────────────────────────────────────────
window.addEventListener('load', runSimulation);


