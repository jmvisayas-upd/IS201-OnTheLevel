function mountSimulator({ variables, indicators, rules }) {
  const selections = new Map();
  const policyTiles = document.getElementById('policyTiles');
  const metrics = document.getElementById('metricCards');
  const affectedIndicators = new Map([...variables.keys()].map(id => [id, new Set()]));
  let openPicker;
  let chart;
  let meterObserver;
  let previousScoring;
  const formatScore = new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format;
  const formatScale = new Intl.NumberFormat('en', { maximumSignificantDigits: 6 }).format;

  for (const [id, variable] of variables) selections.set(id, variable.options[0].id);
  for (const rule of rules) {
    for (const { variable } of rule.conditions) affectedIndicators.get(variable).add(rule.indicator);
  }

  function closePicker(restoreFocus = false) {
    if (!openPicker?.open) return;
    openPicker.open = false;
    if (restoreFocus) openPicker.querySelector('summary').focus();
    openPicker = undefined;
  }

  document.addEventListener('click', event => {
    if (openPicker && !openPicker.contains(event.target)) closePicker();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closePicker(true);
  });

  function createPolicyPicker(id, variable) {
    const selectedOption = variable.options.find(option => option.id === selections.get(id));
    const picker = element('details', null, 'metric-policy');
    const trigger = element('summary', null, 'metric-policy-trigger');
    trigger.setAttribute('aria-label', `Policy options for ${variable.name}. Selected: ${selectedOption.label}`);
    const badge = element('span', selectedOption.label, 'metric-policy-badge');
    badge.title = `${variable.name}: ${selectedOption.label}`;
    const icon = element('span', '⚙︎', 'metric-policy-icon');
    icon.setAttribute('aria-hidden', 'true');
    trigger.append(badge, icon);
    picker.addEventListener('toggle', () => {
      if (!picker.isConnected) return;
      if (picker.open) {
        if (openPicker && openPicker !== picker) closePicker();
        openPicker = picker;
      } else if (openPicker === picker) {
        openPicker = undefined;
      }
    });

    const panel = element('div', null, 'metric-policy-popover');
    for (const option of variable.options) {
      const button = element('button', option.label, 'metric-policy-option');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(option.id === selectedOption.id));
      button.addEventListener('click', () => {
        if (option.id === selections.get(id)) {
          closePicker(true);
          return;
        }
        selections.set(id, option.id);
        renderResults(false, id);
      });
      panel.append(button);
    }

    picker.append(trigger, panel);
    return picker;
  }

  function renderResults(animateMeters = false, restorePickerFor) {
    meterObserver?.disconnect();
    if (animateMeters && typeof IntersectionObserver === 'function' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      meterObserver = new IntersectionObserver((entries, observer) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.replace('meter-pending', 'meter-animating');
          observer.unobserve(entry.target);
        }
      }, { threshold: 0.25 });
    } else {
      meterObserver = undefined;
    }

    const scoring = scoreModel(indicators, rules, selections);
    const { results, activeRules, scale } = scoring;
    const scaled = scale < 1;
    function indicatorCard(id, showDescription = false) {
      const indicator = indicators.get(id);
      const { baseline, total, deltas, score } = results.get(id);
      const card = element('div', null, 'indicator-result');
      if (showDescription && indicator.area) card.append(element('span', indicator.area, 'pill pill-other'));
      const top = element('div', null, 'metric-top');
      const scoreClass = score >= 65 ? 'score-high' : score >= 40 ? 'score-mid' : 'score-low';
      top.append(element('strong', indicator.name), element('span', formatScore(score), `metric-score mono ${scoreClass}`));
      const meter = element('div', null, 'meter-track');
      const fill = element('div', null, 'meter-fill');
      fill.style.width = `${score}%`;
      fill.style.backgroundColor = score >= 65 ? 'var(--success)' : score >= 40 ? 'var(--accent)' : 'var(--danger)';
      if (meterObserver) {
        meter.classList.add('meter-pending');
        meterObserver.observe(meter);
      }
      meter.append(fill);
      card.append(top, meter);
      if (showDescription && indicator.description) card.append(element('p', indicator.description, 'metric-desc'));
      const previousScore = previousScoring?.results.get(id).score;
      if (previousScore !== undefined && previousScore !== score && typeof fill.animate === 'function' &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        fill.animate([{ width: `${previousScore}%` }, { width: `${score}%` }],
          { duration: 300, easing: 'ease-out' });
      }
      const calculation = deltas.map(delta => ` ${delta < 0 ? '−' : '+'} ${formatScore(Math.abs(delta))}`).join('');
      const trace = element('details', null, 'score-trace');
      trace.append(element('summary', 'Score calculation'),
        element('p', `Baseline ${formatScore(baseline)}${calculation} = ${formatScore(total)}${scaled ? ' raw points' : ''}${deltas.length ? '' : ' (no matching rules)'}`));
      if (scaled) {
        trace.append(element('p', `Adjusted score: ${formatScore(baseline)} + (${formatScore(total)} − ${formatScore(baseline)}) × ${formatScale(scale)} = ${formatScore(score)}`));
      }
      card.append(trace);
      return card;
    }

    let restoredTrigger;
    const cards = [...variables].map(([id, variable]) => {
      const card = element('article', null, 'metric-card policy-tile');
      const picker = createPolicyPicker(id, variable);
      card.append(element('h3', variable.name), picker);
      if (id === restorePickerFor) restoredTrigger = picker.querySelector('summary');
      const affected = affectedIndicators.get(id);
      const scores = element('div', null, 'policy-tile-scores');
      if (affected.size) {
        scores.append(...[...affected].map(indicator => indicatorCard(indicator)));
      } else {
        scores.append(element('p', 'No scoring rules are linked to this variable.', 'metric-desc'));
      }
      card.append(scores);
      return card;
    });
    openPicker = undefined;
    policyTiles.replaceChildren(...cards);
    metrics.replaceChildren(...[...indicators.keys()].map(id => indicatorCard(id, true)));
    restoredTrigger?.focus({ preventScroll: true });
    renderComparison(scoring, previousScoring);
    previousScoring = scoring;
    document.getElementById('ruleCount').textContent = activeRules.length;
    document.getElementById('ruleList').replaceChildren(...(activeRules.length ? activeRules.map(rule => {
      const card = element('article', null, 'rule-card');
      const header = element('div', null, 'rule-card-header');
      const title = element('div');
      title.append(element('p', describeRuleConditions(rule, variables, true), 'rule-option'),
        element('h3', indicators.get(rule.indicator).name));
      const sign = rule.delta > 0 ? '+' : '';
      const tone = rule.delta > 0 ? ' rule-delta-positive' : rule.delta < 0 ? ' rule-delta-negative' : '';
      header.append(title, element('span', `${sign}${rule.delta}`, `rule-delta${tone}`));
      card.append(header);
      if (rule.reason) card.append(element('p', rule.reason, 'rule-reason'));
      return card;
    }) : [element('p', 'No rules apply to the selected options.', 'rule-empty')]));

    if (typeof Chart === 'undefined') {
      document.getElementById('chartBox').hidden = true;
      return;
    }

    const values = [...results.values()].map(result => result.score);
    if (chart) {
      chart.data.datasets[0].data = values;
      chart.update();
    } else {
      chart = new Chart(document.getElementById('radarChart'), {
        type: 'radar',
        data: {
          labels: [...indicators.values()].map(indicator => indicator.name),
          datasets: [{
            label: 'Policy Outcome Score (0–100)',
            data: values
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { r: { min: 0, max: 100 } },
          plugins: { legend: { display: false } }
        }
      });
      updateChartTheme();
      window.addEventListener('site-theme-change', updateChartTheme);
    }
  }

  function renderComparison({ results, scale }, previous) {
    const comparison = document.getElementById('scoreComparison');
    const higher = element('ul');
    const lower = element('ul');
    for (const [id, { baseline, score }] of results) {
      const before = previous?.results.get(id).score ?? baseline;
      if (formatScore(score) === formatScore(before)) continue;
      const delta = score - before;
      const list = delta > 0 ? higher : lower;
      list.append(element('li', `${indicators.get(id).name}: ${formatScore(before)} → ${formatScore(score)} (${delta > 0 ? '+' : ''}${formatScore(delta)})`));
    }

    const context = previous ? 'Compared with your previous policy choices.' : 'Compared with the indicator baselines.';
    const scalingNote = scale < 1 || previous?.scale < 1
      ? ' Changes can include the effect of rescaling all indicators together.'
      : '';
    const note = element('p', context + scalingNote, 'tradeoff-context');
    if (!higher.children.length && !lower.children.length) {
      comparison.replaceChildren(note, element('p', 'No indicator scores changed.'));
      return;
    }

    const grid = element('div', null, 'tradeoff-grid');
    for (const [title, list] of [['Higher scores', higher], ['Lower scores', lower]]) {
      const group = element('section', null, 'tradeoff-group');
      group.append(element('h3', title), list.children.length ? list : element('p', 'None'));
      grid.append(group);
    }
    comparison.replaceChildren(note, grid,
      element('p', 'See Active Rules below for the rationale behind the current scores.', 'tradeoff-context'));
  }

  function updateChartTheme() {
    const styles = getComputedStyle(document.documentElement);
    const color = property => styles.getPropertyValue(property).trim();
    const dataset = chart.data.datasets[0];
    dataset.backgroundColor = color('--chart-fill');
    dataset.borderColor = color('--primary');
    dataset.pointBackgroundColor = color('--accent');
    Object.assign(chart.options.scales.r, {
      grid: { color: color('--border') },
      angleLines: { color: color('--border') },
      pointLabels: { color: color('--text') },
      ticks: { color: color('--muted'), backdropColor: color('--surface') }
    });
    chart.update('none');
  }

  document.getElementById('simulatorModel').hidden = false;
  renderResults(true);
}

async function initializeSimulator() {
  const status = document.getElementById('modelStatus');
  try {
    mountSimulator(await loadModel());
    status.hidden = true;
  } catch (error) {
    status.textContent = 'Simulator data could not be loaded. Check your connection and reload this page.';
    console.warn(error.message);
  }
}

initializeSimulator();
