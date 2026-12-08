(() => {
  const root = document.documentElement;
  const dayStarts = 6;
  const nightStarts = 18;
  let timer;

  function updateTheme() {
    const now = new Date();
    const hour = now.getHours();
    const night = hour < dayStarts || hour >= nightStarts;
    const theme = night ? 'night' : 'day';
    if (root.dataset.theme !== theme) {
      root.dataset.theme = theme;
      window.dispatchEvent(new Event('site-theme-change'));
    }

    const next = new Date(now);
    if (hour >= nightStarts) next.setDate(next.getDate() + 1);
    next.setHours(night ? dayStarts : nightStarts, 0, 0, 0);
    clearTimeout(timer);
    timer = setTimeout(updateTheme, next.getTime() - now.getTime());
  }

  window.addEventListener('pageshow', updateTheme);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateTheme();
  });
  updateTheme();
})();
