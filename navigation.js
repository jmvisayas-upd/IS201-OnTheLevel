const topbar = document.querySelector('header.topbar');

function updateTopbar() {
  topbar.classList.toggle('is-scrolled', window.scrollY > 0);
}

window.addEventListener('scroll', updateTopbar, { passive: true });
window.addEventListener('pageshow', updateTopbar);
updateTopbar();

const menuButton = topbar.querySelector('.nav-menu-toggle');
const links = topbar.querySelector('.nav-links');
const mobileLayout = window.matchMedia('(max-width: 950px)');

function setMenuOpen(open) {
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  links.classList.toggle('is-open', open);
}

menuButton.addEventListener('click', () => setMenuOpen(!links.classList.contains('is-open')));
links.addEventListener('click', event => {
  if (event.target.closest('a')) setMenuOpen(false);
});
document.addEventListener('click', event => {
  if (!menuButton.contains(event.target) && !links.contains(event.target)) setMenuOpen(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && links.classList.contains('is-open')) {
    setMenuOpen(false);
    menuButton.focus();
  }
});
mobileLayout.addEventListener('change', () => setMenuOpen(false));
topbar.classList.add('menu-ready');
