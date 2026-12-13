const recordsCacheKey = 'is201.records';

function readCachedRecords() {
  try {
    return JSON.parse(localStorage.getItem(recordsCacheKey));
  } catch {
    return null;
  }
}

async function refreshModel() {
  const path = '/api/v1/is201/data';
  const apiUrl = location.origin === 'https://onthelevel.brtly.ph'
    ? path
    : `https://is201-api.brtly.ph${path}`;
  const response = await fetch(apiUrl, {
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Could not load records: HTTP ${response.status}`);

  const records = await response.json();
  const model = modelFromRecords(records);
  if (!model) throw new Error('The API did not return a usable model.');
  try {
    localStorage.setItem(recordsCacheKey, JSON.stringify(records));
  } catch (error) {
    console.warn('Could not save records locally:', error.message);
  }
  return model;
}
