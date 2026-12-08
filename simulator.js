function mountSimulator({ variables, indicators, rules }) {
  const selections = new Map();
  const grid = document.getElementById('decisionGrid');
  let chart;
  let meterObserver;
  let previousResults;

  for (const [id, variable] of variables) {
    const card = element('article', null, 'decision-card');
    card.append(element('h3', variable.name));
    if (variable.description) card.append(element('p', variable.description));

    const group = element('div', null, 'option-group');
    selections.set(id, variable.options[0].id);

    for (const option of variable.options) {
      const button = element('button', null, 'option-btn');
      button.type = 'button';
      button.append(element('strong', option.label));
      setSelected(button, option.id === selections.get(id));
      button.addEventListener('click', () => {
        selections.set(id, option.id);
        for (const choice of group.children) setSelected(choice, choice === button);
        renderResults();
      });
      group.append(button);
    }

    card.append(group);
    grid.append(card);
  }

  function setSelected(button, selected) {
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  }

  function renderResults(animateMeters = false) {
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

    const { results, activeRules } = scoreModel(indicators, rules, selections);
    const cards = [];
    for (const [id, indicator] of indicators) {
      const { baseline, total, deltas, score } = results.get(id);
      const card = element('div', null, 'metric-card');
      if (indicator.area) card.append(element('span', indicator.area, 'pill pill-other'));
      const top = element('div', null, 'metric-top');
      const scoreClass = score >= 65 ? 'score-high' : score >= 40 ? 'score-mid' : 'score-low';
      top.append(element('strong', indicator.name), element('span', score, `metric-score mono ${scoreClass}`));
      const meter = element('div', null, 'meter-track');
      const fill = element('div', null, 'meter-fill');
      fill.style.width = `${score}%`;
      fill.style.backgroundColor = score >= 65 ? 'var(--success)' : score >= 40 ? 'var(--accent)' : 'var(--danger)';
      if (meterObserver) {
        meter.classList.add('meter-pending');
        meterObserver.observe(meter);
      }
      meter.append(fill);
      card.append(top, meter, element('p', indicator.description, 'metric-desc'));
      const calculation = deltas.map(delta => ` ${delta < 0 ? '−' : '+'} ${Math.abs(delta)}`).join('');
      const outcome = total === score ? `= ${score}` : `= ${total}, capped to ${score}`;
      const trace = element('details', null, 'score-trace');
      trace.append(element('summary', 'Score calculation'),
        element('p', `Baseline ${baseline}${calculation} ${outcome}${deltas.length ? '' : ' (no matching rules)'}`));
      card.append(trace);
      cards.push(card);
    }
    document.getElementById('metricCards').replaceChildren(...cards);
    renderComparison(results, previousResults);
    previousResults = results;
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

  function renderComparison(results, previous) {
    const comparison = document.getElementById('scoreComparison');
    const higher = element('ul');
    const lower = element('ul');
    for (const [id, { baseline, score }] of results) {
      const before = previous?.get(id).score ?? baseline;
      if (score === before) continue;
      const delta = score - before;
      const list = delta > 0 ? higher : lower;
      list.append(element('li', `${indicators.get(id).name}: ${before} → ${score} (${delta > 0 ? '+' : ''}${delta})`));
    }

    const context = previous ? 'Compared with your previous policy choices.' : 'Compared with the indicator baselines.';
    const note = element('p', context, 'tradeoff-context');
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
