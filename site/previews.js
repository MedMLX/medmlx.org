// Load each catalog picture as its card approaches the viewport.
const previews = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting || !target.isConnected) continue;
    target.classList.add('in-range');
    previews.unobserve(target);
  }
}, { rootMargin: '64px 0px' });

/** Observe the new page after navigation or initial catalog filtering. */
export function observePreviews() {
  previews.disconnect();
  for (const card of document.querySelectorAll('.catalog-thumb')) {
    previews.observe(card);
  }
}

// Load visible cards while the renderer downloads. Query links need the
// renderer to apply their filters before we know which cards are visible.
if (!location.search) observePreviews();
