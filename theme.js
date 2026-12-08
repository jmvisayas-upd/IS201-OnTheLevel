(() => {
  const root = document.documentElement;
  const dayStarts = 6;
  const nightStarts = 18;
  const preferenceKey = 'is201.theme';
  let preference = 'auto';
  let timer;
  let choices = [];

  function restorePreference() {
    try {
      const saved = localStorage.getItem(preferenceKey);
      preference = saved === 'day' || saved === 'night' ? saved : 'auto';
    } catch {
      // Keep the current selection if storage is unavailable.
    }
    updateTheme();
  }

  function updateTheme() {
    clearTimeout(timer);
    for (const choice of choices) {
      choice.setAttribute('aria-pressed', String(choice.value === preference));
    }
    const now = new Date();
    const hour = now.getHours();
    const automaticNight = hour < dayStarts || hour >= nightStarts;
    const theme = preference === 'auto' ? (automaticNight ? 'night' : 'day') : preference;
    if (root.dataset.theme !== theme) {
      root.dataset.theme = theme;
      window.dispatchEvent(new Event('site-theme-change'));
    }

    if (preference === 'auto') {
      const next = new Date(now);
      if (hour >= nightStarts) next.setDate(next.getDate() + 1);
      next.setHours(automaticNight ? dayStarts : nightStarts, 0, 0, 0);
      timer = setTimeout(updateTheme, next.getTime() - now.getTime());
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const picker = document.querySelector('.theme-picker');
    const toggle = picker.querySelector('summary');
    choices = picker.querySelectorAll('.theme-option');
    updateTheme();

    for (const choice of choices) {
      choice.addEventListener('click', () => {
        preference = choice.value;
        try {
          localStorage.setItem(preferenceKey, preference);
        } catch {
          // Keep the selection for this page even if it cannot be saved.
        }
        updateTheme();
        picker.open = false;
        toggle.focus();
      });
    }

    document.addEventListener('click', event => {
      if (picker.open && !picker.contains(event.target)) picker.open = false;
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && picker.open) {
        picker.open = false;
        toggle.focus();
      }
    });
  });
  window.addEventListener('pageshow', restorePreference);
  window.addEventListener('storage', event => {
    if (event.key === preferenceKey || event.key === null) restorePreference();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) updateTheme();
  });
  restorePreference();
})();
