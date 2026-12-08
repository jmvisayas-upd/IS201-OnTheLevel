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
