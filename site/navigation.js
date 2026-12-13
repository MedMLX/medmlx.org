// Shared by the main site and the standalone image credits page.
const header = document.querySelector('.site-header');
const nav = document.querySelector('#site-nav');
const menuButton = document.querySelector('.menu-toggle');
const menuLabel = menuButton.querySelector('[data-menu-label]');

/** Collapse the mobile navigation and update its accessibility state. */
export function closeMenu() {
  nav.classList.remove('is-open');
  document.documentElement.classList.remove('menu-open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuLabel.textContent = 'Menu';
}

menuButton.addEventListener('click', event => {
  const open = nav.classList.toggle('is-open');
  document.documentElement.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuLabel.textContent = open ? 'Close' : 'Menu';
  // Keyboard activation has no click count; only then move focus into the menu.
  if (open && event.detail === 0) nav.querySelector('a')?.focus();
});

// This is a disclosure, so Tab can leave the links without a focus trap.
header.addEventListener('focusout', event => {
  // WebKit can clear focus during a pointer click inside the menu.
  // Outside clicks are handled separately from keyboard focus changes.
  if (event.relatedTarget && !header.contains(event.relatedTarget)) closeMenu();
});

// The phone menu does not survive a resize to the desktop layout.
const desktop = matchMedia('(min-width: 721px)');
function updateFooter() {
  for (const section of document.querySelectorAll('.footer-columns details')) section.open = desktop.matches;
}
desktop.addEventListener('change', closeMenu);
desktop.addEventListener('change', updateFooter);
updateFooter();

document.addEventListener('click', event => {
  // A click outside the open menu closes it.
  if (nav.classList.contains('is-open') && !nav.contains(event.target) && !menuButton.contains(event.target)) closeMenu();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('is-open')) {
    closeMenu();
    menuButton.focus();
  }
});

header.classList.add('navigation-ready');
