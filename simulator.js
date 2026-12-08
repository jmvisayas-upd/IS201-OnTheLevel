function modelFromRecords(records) {
  if (!Array.isArray(records)) return null;

  const variables = new Map();
  const indicators = new Map();
  for (const record of records) {
    if (!record?.id || !record.data) continue;
    const { id, kind, data } = record;
    if (kind === 'variables' && Array.isArray(data.options)) {
      const options = data.options.filter(option => option?.id && option.label);
      if (options.length) variables.set(id, { ...data, options });
    }
    if (kind === 'indicators' && data.baseline != null &&
        data.baseline !== '' && Number.isFinite(Number(data.baseline))) {
      indicators.set(id, { ...data, baseline: Number(data.baseline) });
    }
  }

  if (!variables.size || !indicators.size) return null;

  const rules = records.filter(record => {
    if (record?.kind !== 'rules' || !record.data) return false;
    const { variable, option, indicator, delta } = record.data;
    return indicators.has(indicator) && delta != null && delta !== '' &&
      Number.isFinite(Number(delta)) &&
      variables.get(variable)?.options.some(choice => choice.id === option);
  }).map(({ data }) => ({ ...data, delta: Number(data.delta) }));

  return { variables, indicators, rules };
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function mountSimulator({ variables, indicators, rules }) {
  const selections = new Map();
  const grid = document.getElementById('decisionGrid');
  let chart;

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

  function renderResults() {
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
      fill.style.backgroundColor = score >= 65 ? '#15803D' : score >= 40 ? '#D97706' : '#B91C1C';
      meter.append(fill);
      card.append(top, meter, element('p', indicator.description, 'metric-desc'));
      cards.push(card);
    }
    document.getElementById('metricCards').replaceChildren(...cards);
    document.getElementById('ruleCount').textContent = activeRules.length;
    document.getElementById('ruleList').replaceChildren(...(activeRules.length ? activeRules.map(rule => {
      const variable = variables.get(rule.variable);
      const choice = variable.options.find(option => option.id === rule.option);
      const sign = rule.delta > 0 ? '+' : '';
      const badge = element('div', null, 'interaction-badge');
      badge.append(element('h4', `${choice.label} → ${indicators.get(rule.indicator).name} (${sign}${rule.delta})`));
      if (rule.reason) badge.append(element('p', rule.reason));
      return badge;
    }) : [element('p', 'No rules apply to the selected options.')]));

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
            data: values,
            backgroundColor: 'rgba(19, 78, 74, 0.18)',
            borderColor: '#134E4A',
            pointBackgroundColor: '#D97706'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { r: { min: 0, max: 100 } },
          plugins: { legend: { display: false } }
        }
      });
    }
  }

  document.getElementById('simulatorModel').hidden = false;
  renderResults();
}

async function initializeSimulator() {
  const status = document.getElementById('modelStatus');
  try {
    // Browsers can give distinct file:// pages separate local storage.
    const model = modelFromRecords(readCachedRecords()) ?? modelFromRecords(await refreshRecords());
    if (!model) throw new Error('The records did not contain a usable model.');
    mountSimulator(model);
    status.hidden = true;
  } catch (error) {
    status.textContent = 'Simulator data could not be loaded. Check your connection and reload this page.';
    console.warn(error.message);
  }
}

initializeSimulator();
