function renderModelReference({ variables, indicators, rules }) {
  const variableCards = document.getElementById('modelVariables');
  for (const { name, description, options } of variables.values()) {
    const card = element('article', null, 'card');
    card.append(element('h3', name));
    if (description) card.append(element('p', description));

    const list = element('ul');
    list.style.paddingInlineStart = '1.25rem';
    list.append(...options.map(option => element('li', option.label)));
    card.append(list);
    variableCards.append(card);
  }

  const indicatorCards = document.getElementById('modelIndicators');
  for (const { name, area, description, interpretation, baseline } of indicators.values()) {
    const card = element('article', null, 'card');
    if (area) card.append(element('span', area, 'pill pill-other'));
    card.append(element('h3', name), element('p', `Baseline: ${baseline}`));
    if (description) card.append(element('p', description));
    if (interpretation) appendDetail(card, 'Interpretation', interpretation);
    indicatorCards.append(card);
  }

  renderModelAdjustments('modelRules', rules.filter(rule => rule.kind === 'rules'), variables, indicators, 'No rules are available.');
  renderModelAdjustments('modelInteractions', rules.filter(rule => rule.kind === 'interactions'), variables, indicators, 'No interactions are available.');
}

function renderModelAdjustments(tableId, rules, variables, indicators, emptyMessage) {
  const ruleRows = document.getElementById(tableId);
  for (const rule of rules) {
    const indicator = indicators.get(rule.indicator);
    const change = rule.delta > 0 ? `+${rule.delta}` : String(rule.delta);
    const row = element('tr');
    const rationale = element('td');
    if (rule.reason) rationale.append(element('p', rule.reason));
    appendDetail(rationale, 'Evidence', rule.evidence);
    appendDetail(rationale, 'Weight justification', rule.weightJustification);
    appendDetail(rationale, 'Course concepts', rule.courseConcepts);
    appendDetail(rationale, 'Assumptions', rule.assumptions);
    appendDetail(rationale, 'Limitations', rule.limitations);
    row.append(element('td', describeRuleConditions(rule, variables, true)),
      element('td', indicator.name), element('td', change), rationale);
    ruleRows.append(row);
  }

  if (!rules.length) {
    const row = element('tr');
    const cell = element('td', emptyMessage);
    cell.colSpan = 4;
    row.append(cell);
    ruleRows.append(row);
  }
}

function appendDetail(container, label, value) {
  if (!value) return;
  const detail = element('details');
  detail.append(element('summary', label), element('p', value));
  container.append(detail);
}

async function initializeModelReference() {
  const status = document.getElementById('modelStatus');
  try {
    renderModelReference(await loadModel());
    document.getElementById('modelReference').hidden = false;
    status.hidden = true;
  } catch (error) {
    status.textContent = 'Model data could not be loaded. Check your connection and reload this page.';
    console.warn(error.message);
  }
}

initializeModelReference();
