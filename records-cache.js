const recordsCacheKey = 'is201.records';

function readCachedRecords() {
  try {
    return JSON.parse(localStorage.getItem(recordsCacheKey));
  } catch {
    return null;
  }
}

async function refreshRecords() {
  const response = await fetch('https://is201-api.brtly.ph/api/v1/is201/data', {
    cache: 'no-store'
  });
  if (!response.ok) throw new Error(`Could not load records: HTTP ${response.status}`);

  const records = await response.json();
  if (!Array.isArray(records)) throw new Error('Expected a list of model records.');
  try {
    localStorage.setItem(recordsCacheKey, JSON.stringify(records));
  } catch (error) {
    console.warn('Could not save records locally:', error.message);
  }
  return records;
}
