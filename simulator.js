function mountSimulator({ variables, indicators, rules }) {
  const selections = new Map();
  const grid = document.getElementById('decisionGrid');
  let chart;
  let meterObserver;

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

    const scores = new Map([...indicators].map(([id, indicator]) => [id, indicator.baseline]));
    const activeRules = rules.filter(rule => selections.get(rule.variable) === rule.option);
    for (const rule of activeRules) {
      scores.set(rule.indicator, scores.get(rule.indicator) + rule.delta);
    }

    const cards = [];
    for (const [id, indicator] of indicators) {
      const score = Math.min(100, Math.max(0, scores.get(id)));
      scores.set(id, score);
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
      cards.push(card);
    }
    document.getElementById('metricCards').replaceChildren(...cards);
    document.getElementById('ruleCount').textContent = activeRules.length;
    document.getElementById('ruleList').replaceChildren(...(activeRules.length ? activeRules.map(rule => {
      const variable = variables.get(rule.variable);
      const choice = variable.options.find(option => option.id === rule.option);
      const card = element('article', null, 'rule-card');
      const header = element('div', null, 'rule-card-header');
      const title = element('div');
      title.append(element('p', choice.label, 'rule-option'),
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

    const values = [...scores.values()];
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
