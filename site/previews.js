// Native lazy loading reaches several rows ahead, and preload="none" does
// not defer video posters. Load each still once as its card approaches.
const previews = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting || !target.isConnected) continue;
    if (target.dataset.poster) target.poster = target.dataset.poster;
    else target.classList.add('in-range');
    previews.unobserve(target);
  }
}, { rootMargin: '64px 0px' });

/** Observe the new page after navigation or initial catalog filtering. */
export function observePreviews() {
  previews.disconnect();
  for (const card of document.querySelectorAll('.catalog-thumb, video[data-poster]')) {
    previews.observe(card);
  }
}

// Load visible cards while the renderer downloads. Query links need the
// renderer to apply their filters before we know which cards are visible.
if (!location.search) observePreviews();
