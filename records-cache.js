(async () => {
  const token = window.IS201_RECORDS_TOKEN;
  if (!token) return;

  try {
    const response = await fetch('https://is201-api.brtly.ph/records', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const records = await response.json();
    localStorage.setItem('is201.records', JSON.stringify(records));
  } catch (error) {
    console.warn('Could not refresh the records cache:', error.message);
  }
})();
