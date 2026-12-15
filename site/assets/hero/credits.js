import '../../navigation.js';

const search = document.querySelector('#credit-search');
const status = document.querySelector('#credit-status');
// Match spelling variants such as nnU-Net / nnunet and SAM 3 / sam3.
const normalize = text => text.toLowerCase().replace(/[\s./-]+/g, '');
const entries = [...document.querySelectorAll('.credit-list details')].map(element => ({
  element,
  text: normalize(element.textContent + ' ' + (element.dataset.models || '')),
}));

function filterCredits() {
  const query = normalize(search.value);
  let count = 0;
  for (const { element, text } of entries) {
    element.hidden = !text.includes(query);
    if (!element.hidden) count++;
  }
  status.classList.toggle('sr-only', count > 0);
  status.textContent = count ? `${count} image credit${count === 1 ? '' : 's'}` : 'No matching images.';
}

// A linked collection's terms may be collapsed or filtered out.
function revealTerms() {
  // On first load, the module can run before the browser assigns :target.
  const entry = document.getElementById(location.hash.slice(1));
  if (!entry?.matches('.credit-list details')) return;
  if (entry.hidden) {
    search.value = '';
    filterCredits();
  }
  entry.open = true;
  entry.scrollIntoView();
  entry.querySelector('summary').focus({ preventScroll: true });
}

search.parentElement.hidden = false;
search.addEventListener('input', filterCredits);
window.addEventListener('hashchange', revealTerms);
document.querySelector('.credit-list').addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash) revealTerms();
});
filterCredits();
revealTerms();
