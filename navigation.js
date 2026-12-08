const topbar = document.querySelector('header.topbar');

function updateTopbar() {
  topbar.classList.toggle('is-scrolled', window.scrollY > 0);
}

window.addEventListener('scroll', updateTopbar, { passive: true });
window.addEventListener('pageshow', updateTopbar);
updateTopbar();
