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
    if (kind === 'indicators' && data.baseline != null && data.baseline !== '') {
      const baseline = Number(data.baseline);
      if (baseline >= 0 && baseline <= 100) indicators.set(id, { ...data, baseline });
    }
  }

  if (!variables.size || !indicators.size) return null;

  const rules = [];
  for (const record of records) {
    if (!record?.data || !['rules', 'interactions'].includes(record.kind)) continue;
    const data = record.data;
    const { variable, option, indicator, delta } = data;
    const conditions = record.kind === 'interactions'
      ? [{ variable, option }, { variable: data.variable2, option: data.option2 }]
      : data.conditions ?? [{ variable, option }];
    if (!indicators.has(indicator) || delta == null || delta === '' ||
        !Number.isFinite(Number(delta)) || !Array.isArray(conditions) || !conditions.length ||
        conditions.some(condition => !variables.get(condition?.variable)?.options.some(
          choice => choice.id === condition.option
        )) || new Set(conditions.map(condition => condition.variable)).size !== conditions.length) continue;
    rules.push({ ...data, kind: record.kind, conditions, delta: Number(delta) });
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
  // Allow a few floating-point units at the 0–100 score scale.
  const boundaryTolerance = 4 * Number.EPSILON * 100;
  let scale = 1;
  for (const { baseline, total } of results.values()) {
    if (total - 100 > boundaryTolerance) {
      scale = Math.min(scale, (100 - baseline) / (total - baseline));
    }
    if (total < -boundaryTolerance) {
      scale = Math.min(scale, baseline / (baseline - total));
    }
  }
  for (const result of results.values()) {
    const adjusted = result.baseline + (result.total - result.baseline) * scale;
    // Guard against floating-point rounding at a boundary.
    result.score = Math.min(100, Math.max(0, adjusted));
  }
  return { results, activeRules, scale };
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
    return await refreshModel();
  } catch (error) {
    if (!cachedModel) throw error;
    console.warn('Showing the saved model because fresh records could not be loaded:', error.message);
    return cachedModel;
  }
}
