(async () => {
  try {
    const response = await fetch('https://is201-api.brtly.ph/api/v1/is201/data');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const records = await response.json();
    localStorage.setItem('is201.records', JSON.stringify(records));
  } catch (error) {
    console.warn('Could not refresh the records cache:', error.message);
  }
})();
