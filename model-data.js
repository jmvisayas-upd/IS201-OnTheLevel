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

  const rules = [];
  for (const record of records) {
    if (record?.kind !== 'rules' || !record.data) continue;
    const data = record.data;
    const { variable, option, indicator, delta } = data;
    const conditions = data.conditions ?? [{ variable, option }];
    if (!indicators.has(indicator) || delta == null || delta === '' ||
        !Number.isFinite(Number(delta)) || !Array.isArray(conditions) || !conditions.length ||
        conditions.some(condition => !variables.get(condition?.variable)?.options.some(
          choice => choice.id === condition.option
        )) || new Set(conditions.map(condition => condition.variable)).size !== conditions.length) continue;
    rules.push({ ...data, conditions, delta: Number(delta) });
  }

  return { variables, indicators, rules };
}

function scoreModel(indicators, rules, selections) {
  const results = new Map([...indicators].map(([id, { baseline }]) =>
    [id, { baseline, total: baseline, deltas: [] }]));
  const activeRules = rules.filter(rule =>
    rule.conditions.every(({ variable, option }) => selections.get(variable) === option));
  for (const { indicator, delta } of activeRules) {
    const result = results.get(indicator);
    result.total += delta;
    result.deltas.push(delta);
  }
  for (const result of results.values()) {
    result.score = Math.min(100, Math.max(0, result.total));
  }
  return { results, activeRules };
}

function describeRuleConditions({ conditions }, variables, includeVariable = false) {
  return conditions.map(({ variable, option }) => {
    const { name, options } = variables.get(variable);
    const label = options.find(choice => choice.id === option).label;
    return includeVariable ? `${name}: ${label}` : label;
  }).join(' + ');
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function loadModel() {
  const cachedModel = modelFromRecords(readCachedRecords());
  try {
    const model = modelFromRecords(await refreshRecords());
    if (!model) throw new Error('The API did not return a usable model.');
    return model;
  } catch (error) {
    if (!cachedModel) throw error;
    console.warn('Showing the saved model because fresh records could not be loaded:', error.message);
    return cachedModel;
  }
}
