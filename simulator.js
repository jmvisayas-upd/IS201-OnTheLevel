function mountSimulator({ variables, indicators, rules }) {
  const selections = new Map();
  const metrics = document.getElementById('metricCards');
  const relatedVariables = new Map([...indicators.keys()].map(id => [id, new Set()]));
  const badgeVariables = new Map();
  let openPicker;
  let chart;
  let meterObserver;
  let previousScoring;
  const formatScore = new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format;
  const formatScale = new Intl.NumberFormat('en', { maximumSignificantDigits: 6 }).format;

  for (const [id, variable] of variables) selections.set(id, variable.options[0].id);
  for (const rule of rules) {
    for (const { variable } of rule.conditions) relatedVariables.get(rule.indicator).add(variable);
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

  function createPolicyPicker(id, indicator) {
    const linked = relatedVariables.get(id);
    const ordered = [...linked, ...[...variables.keys()].filter(variable => !linked.has(variable))];
    const badgeVariableId = badgeVariables.get(id) ?? ordered[0];
    const badgeVariable = variables.get(badgeVariableId);
    const selectedOption = badgeVariable.options.find(option => option.id === selections.get(badgeVariableId));
    const picker = element('details', null, 'metric-policy');
    const trigger = element('summary', null, 'metric-policy-trigger');
    trigger.setAttribute('aria-label', `Policy options for ${indicator.name}. ${badgeVariable.name}: ${selectedOption.label}`);
    const badge = element('span', selectedOption.label, 'metric-policy-badge');
    badge.title = `${badgeVariable.name}: ${selectedOption.label}`;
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
    for (const variableId of ordered) {
      const variable = variables.get(variableId);
      const field = element('label', null, 'metric-policy-field');
      field.append(element('span', variable.name));
      const select = element('select');
      for (const option of variable.options) {
        const entry = element('option', option.label);
        entry.value = option.id;
        select.append(entry);
      }
      select.value = selections.get(variableId);
      select.addEventListener('change', () => {
        selections.set(variableId, select.value);
        badgeVariables.set(id, variableId);
        for (const [indicatorId, related] of relatedVariables) {
          if (related.has(variableId)) badgeVariables.set(indicatorId, variableId);
        }
        renderResults(false, id);
      });
      field.append(select);
      panel.append(field);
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
    const cards = [];
    let restoredTrigger;
    for (const [id, indicator] of indicators) {
      const { baseline, total, deltas, score } = results.get(id);
      const card = element('article', null, 'metric-card');
      if (indicator.area) card.append(element('span', indicator.area, 'pill pill-other'));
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
      const picker = createPolicyPicker(id, indicator);
      if (id === restorePickerFor) restoredTrigger = picker.querySelector('summary');
      card.append(top, picker, meter, element('p', indicator.description, 'metric-desc'));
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
      cards.push(card);
    }
    openPicker = undefined;
    metrics.replaceChildren(...cards);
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
