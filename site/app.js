// Browser behavior: routing, page metadata, media and interactive controls.
// render.js builds the markup; the exporter prerenders the same markup.
import { observePreviews } from './previews.js';
import { closeMenu } from './navigation.js';

const main = document.querySelector('#main');
const announcer = document.querySelector('#announcer');
const copyResets = new WeakMap();
let disposeHero = () => {};
let disposeAutoplayLoops = () => {};
let disposeScrubs = () => {};
let renderedLocation = '';
let renderer;
let navigation = 0;
let announcerReset;

// Catalog filtering and report command builder

const namedModels = 3;

/**
 * When a search misses a card's own text, name the card's models it finds, best match first,
 * in one line under the caption. Return how many matched.
 */
function showModels(item, query, own) {
  const line = item.querySelector('.catalog-matches');
  if (!line) return 0;
  const rows = [...item.querySelectorAll('.catalog-models [data-model]')];
  const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const matches = own ? [] : rows.filter(row => renderer.matchesModel(row.dataset.model, query));
  // Rank by where the terms first appear: ID, name and summary words come before output labels.
  const rank = row => {
    const words = row.dataset.model.split(' ');
    return terms.reduce((sum, term) => sum + words.findIndex(word => word.startsWith(term)), 0);
  };
  const names = matches.sort((a, b) => rank(a) - rank(b)).map(row => row.textContent);
  const shown = names.slice(0, namedModels);
  const rest = names.length - shown.length;
  const list = shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown[0];
  line.textContent = !shown.length ? '' : rest ? `Includes ${shown.join(', ')} and ${rest} more` : `Includes ${list}`;
  line.hidden = !names.length;
  return names.length;
}

/** Hide catalog items outside the current search and task; announce the count. */
function filterCatalog({ updateQuery = false } = {}) {
  const search = document.querySelector('#model-search');
  if (!search) return;
  const task = document.querySelector('input[name="task"]:checked')?.value || '';
  const query = search.value.trim();
  // A package can have several entries (nnU-Net and SIAM), so show distinct packages and visible models.
  const packages = new Set();
  let visibleModels = 0;
  for (const group of document.querySelectorAll('.catalog-group')) {
    const groupPackages = new Set();
    let groupModels = 0;
    for (const item of group.querySelectorAll('.catalog-item')) {
      const own = renderer.matchesModel(item.dataset.search, query);
      const visible = (!task || group.dataset.task === task) && (showModels(item, query, own) > 0 || own);
      item.hidden = !visible;
      if (visible) {
        groupPackages.add(item.dataset.package);
        groupModels += 1;
      }
    }
    group.hidden = groupModels === 0;
    const count = group.querySelector('.catalog-count');
    count.textContent = groupModels;
    count.dataset.unit = groupModels === 1 ? 'model' : 'models';
    groupPackages.forEach(name => packages.add(name));
    visibleModels += groupModels;
  }
  // On phones the first visible task heading doubles as the filter. Keep the
  // select available in the form when a query hides every heading.
  const picker = document.querySelector('#catalog-task');
  const heading = document.querySelector('.catalog-group:not([hidden]) .catalog-task-name');
  const host = heading || search.form;
  if (picker.parentElement !== host) host.append(picker);
  const count = packages.size;
  const packageLabel = `${count} ${count === 1 ? 'package' : 'packages'}`;
  document.querySelector('#catalog-status').textContent = visibleModels > count
    ? `${packageLabel} · ${visibleModels} models`
    : packageLabel;
  document.querySelector('#catalog-empty').hidden = count !== 0;
  if (updateQuery) {
    const parameters = new URLSearchParams(location.search);
    const text = search.value.trim();
    if (text) parameters.set('q', text);
    else parameters.delete('q');
    if (task) parameters.set('task', task);
    else parameters.delete('task');
    if (search.form.elements.namedItem('view').value === 'list') parameters.set('view', 'list');
    else parameters.delete('view');
    const searchString = parameters.toString();
    history.replaceState(history.state, '', `${location.pathname}${searchString ? `?${searchString}` : ''}${location.hash}`);
    renderedLocation = location.pathname + location.search;
  }
}

// Media

/** Play visible examples on the homepage and in the model guide. */
function setupAutoplayLoops() {
  const videos = [...document.querySelectorAll('.task-media video, [data-autoplay-loop] video')];
  if (!videos.length) return () => {};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = new AbortController();
  const { signal } = controls;
  const visible = new Set();
  const unload = video => {
    if (!video.hasAttribute('src')) return;
    video.classList.remove('playing');
    video.removeAttribute('src');
    video.load();
  };
  const sync = () => {
    if (motion.matches || navigator.connection?.saveData) {
      videos.forEach(unload);
      return;
    }
    for (const video of videos) {
      if (document.hidden || !visible.has(video)) {
        video.pause();
        continue;
      }
      if (!video.hasAttribute('src')) video.src = video.dataset.src;
      if (video.paused) video.play().catch(error => {
        // A blocked autoplay or an interrupted load leaves the still visible.
        if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') throw error;
      });
    }
  };
  const observer = new IntersectionObserver(entries => {
    if (signal.aborted) return;
    for (const entry of entries) {
      if (entry.intersectionRatio >= 0.25) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    sync();
  }, { threshold: 0.25 });
  for (const video of videos) {
    video.muted = true;
    video.addEventListener('playing', () => video.classList.add('playing'), { signal });
    observer.observe(video);
  }
  motion.addEventListener('change', sync, { signal });
  navigator.connection?.addEventListener('change', sync, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  return () => {
    controls.abort();
    observer.disconnect();
    videos.forEach(unload);
  };
}

/** Stream only views whose deployed route can seek beyond the downloaded frames. */
function setupSeekableVideo(video, stream, onReady) {
  const download = new AbortController();
  let pending = false;
  let objectUrl = '';
  let ready = false;
  const checkBuffer = () => {
    if (ready || !video.readyState) return;
    // Let the poster finish loading before playback competes for bandwidth.
    // A browser that suspends preloading needs play() to fetch more frames.
    if (stream && video.networkState !== video.NETWORK_IDLE &&
        (!video.buffered.length || video.buffered.end(0) < 0.6)) return;
    ready = true;
    onReady();
  };
  const options = { signal: download.signal };
  video.addEventListener('loadedmetadata', checkBuffer, options);
  if (stream) {
    video.addEventListener('progress', checkBuffer, options);
    video.addEventListener('suspend', checkBuffer, options);
    video.addEventListener('error', () => {
      ready = false;
      video.removeAttribute('src');
      video.load();
    }, options);
  }
  const load = async () => {
    if (pending || video.hasAttribute('src') || download.signal.aborted) return;
    if (stream) {
      video.preload = 'auto';
      video.src = video.dataset.src;
      return;
    }
    pending = true;
    let blob;
    try {
      const response = await fetch(video.dataset.src, { signal: download.signal });
      if (!response.ok) return;
      // A response-backed blob can stall on paused seeks in WebKit.
      blob = new Blob([await response.arrayBuffer()], { type: 'video/mp4' });
    } catch {
      // Keep the poster. A later visit or gesture can retry the download.
      return;
    } finally {
      pending = false;
    }
    if (download.signal.aborted) return;
    objectUrl = URL.createObjectURL(blob);
    video.src = objectUrl;
  };
  const dispose = () => {
    download.abort();
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };
  return { load, dispose, get ready() { return ready; } };
}

/**
 * Interactive model views. A turntable is a looping video, one angle per frame; a
 * slice stack is a video that runs down the slices and back up. Dragging and the
 * arrow keys seek frame by frame. Views can resume when inspection ends.
 * Reduced motion and data saving keep the poster until someone scrubs.
 * A view switch shows one view of a figure at a time.
 */
function setupScrubs() {
  const views = [...document.querySelectorAll('[data-scrub]')];
  if (!views.length && !document.querySelector('.page-media [data-view]')) return () => {};
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const cleanups = [];
  const cortex = document.querySelector('.cortex canvas');
  if (cortex) {
    const controller = new AbortController();
    const { signal } = controller;
    cleanups.push(() => controller.abort());
    import('./cortex.js').then(({ setupCortex }) => {
      if (!signal.aborted) return setupCortex(cortex, signal);
    }).catch(error => {
      if (!signal.aborted) console.error('Could not load the SynthSeg surface', error);
    });
  }
  const syncs = new Map();
  for (const view of views) {
    const video = view.querySelector('video');
    const slices = view.dataset.scrub === 'slices';
    const turn = view.dataset.scrub === 'turn';
    const resumeAfterScrub = view.hasAttribute('data-resume-after-scrub');
    const fps = Number(view.dataset.fps);
    let userPaused = false;
    let visible = false;
    let drag = null;
    let keyboardIdleTimer = 0;
    let pendingPosition = null;
    // The source preview serves whole files. Only the exported site has the range route.
    const stream = video.hasAttribute('data-stream') && main.hasAttribute('data-path');
    const source = setupSeekableVideo(video, stream, () => {
      if (pendingPosition) show(pendingPosition.position, pendingPosition.offset);
      sync();
    });
    // Distinct frames: every angle, or each slice once (the video also runs back up).
    const count = () => {
      const total = Math.round((video.duration || 0) * fps);
      return slices && total ? (total + 2) / 2 : total;
    };
    const current = () => {
      const total = Math.round((video.duration || 0) * fps);
      const frame = Math.floor(video.currentTime * fps) % Math.max(total, 1);
      const n = count();
      return !slices || frame < n ? frame : 2 * (n - 1) - frame;
    };
    const play = () => video.play().catch(error => {
      if (error.name === 'NotAllowedError') {
        userPaused = true;
        sync();
      } else if (error.name !== 'AbortError') throw error;
    });
    let frameCallback = 0;
    const seek = time => {
      if (video.currentTime === time && (video.paused || frameCallback)) return;
      video.cancelVideoFrameCallback(frameCallback);
      // Keep the decoder running until Safari presents the new frame. Slow the
      // clock while inspecting; normal playback restores the view's rate.
      video.playbackRate = 0.25;
      if (video.paused) play();
      video.currentTime = time;
      const holdPresentedFrame = (_, { mediaTime }) => {
        frameCallback = 0;
        if (video.paused) return;
        // WebKit can present a streamed frame two ticks behind the media clock.
        if (video.seeking || Math.abs(mediaTime - video.currentTime) > (stream ? 2 : 1) / fps) {
          frameCallback = video.requestVideoFrameCallback(holdPresentedFrame);
        } else {
          video.pause();
          // Presentation callbacks can arrive a frame late. Hold the requested
          // frame so the next arrow press advances from the selected slice.
          if (Math.floor(video.currentTime * fps) !== Math.floor(time * fps)) video.currentTime = time;
        }
      };
      frameCallback = video.requestVideoFrameCallback(holdPresentedFrame);
    };
    // Retain the requested position if the user interacts before metadata arrives.
    const show = (position, offset = 0) => {
      source.load();
      const n = count();
      if (!n) {
        pendingPosition = { position, offset };
        return;
      }
      pendingPosition = null;
      const index = position(n) + offset;
      const frame = slices ? Math.min(Math.max(index, 0), n - 1) : ((index % n) + n) % n;
      // Seek to the middle of the frame so rounding never lands on its neighbour.
      seek((frame + 0.5) / fps);
    };
    const sync = () => {
      const still = motion.matches || navigator.connection?.saveData;
      if (visible && !view.hidden && !userPaused && !drag && !keyboardIdleTimer && !still && !document.hidden) {
        source.load();
        if (source.ready) {
          video.cancelVideoFrameCallback(frameCallback);
          frameCallback = 0;
          // The view's default playback speed; dragging is unaffected.
          video.playbackRate = Number(view.dataset.rate) || 1;
          play();
        }
      } else if (!visible || view.hidden || document.hidden || !frameCallback) {
        video.pause();
      }
    };
    syncs.set(view, sync);
    const down = event => {
      if (drag) return;
      drag = { x: event.clientX, y: event.clientY, frame: current(), id: event.pointerId, moved: false };
      sync();
      source.load();
      view.setPointerCapture(event.pointerId);
      view.classList.add('dragging');
    };
    const move = event => {
      if (!drag || event.pointerId !== drag.id) return;
      const { frame } = drag;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
      drag.moved = true;
      if (!slices) {
        // A full-width drag spans one loop or about 300 degrees of a turntable.
        const fraction = dx / view.clientWidth * (turn ? -0.83 : 1);
        show(n => frame + Math.round(fraction * n));
        return;
      }
      const distance = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      show(n => frame + Math.round(distance / Math.max(view.clientHeight * 1.5 / n, 1.5)));
    };
    const up = event => {
      if (!drag || event.pointerId !== drag.id) return;
      // A tap always toggles playback. A canceled touch (such as scrolling)
      // leaves the previous playback choice intact.
      if (event.type === 'pointerup' && !view.hidden) {
        if (!drag.moved) userPaused = !userPaused;
        else if (!resumeAfterScrub) userPaused = true;
      }
      drag = null;
      view.classList.remove('dragging');
      sync();
    };
    const key = event => {
      const forward = turn ? ['ArrowLeft'] : ['ArrowRight', 'ArrowDown'];
      const back = turn ? ['ArrowRight'] : ['ArrowLeft', 'ArrowUp'];
      const step = forward.includes(event.key) ? 1 : back.includes(event.key) ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      if (resumeAfterScrub) {
        // Hold the selected frame between repeated arrow presses.
        clearTimeout(keyboardIdleTimer);
        keyboardIdleTimer = setTimeout(() => {
          keyboardIdleTimer = 0;
          sync();
        }, 700);
      } else {
        userPaused = true;
      }
      sync();
      const offset = step * (turn ? 3 : 1);
      const base = current();
      show(pendingPosition?.position ?? (() => base), (pendingPosition?.offset ?? 0) + offset);
    };
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) visible = entry.isIntersecting;
      sync();
    }, { threshold: 0.25 });
    observer.observe(view);
    view.addEventListener('pointerdown', down);
    view.addEventListener('pointermove', move);
    view.addEventListener('pointerup', up);
    view.addEventListener('pointercancel', up);
    view.addEventListener('keydown', key);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    cleanups.push(() => {
      observer.disconnect();
      motion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      video.cancelVideoFrameCallback(frameCallback);
      clearTimeout(keyboardIdleTimer);
      source.dispose();
    });
  }
  const figure = document.querySelector('.page-media:has(.viewer-expand)');
  if (figure) {
    // Keep the videos in place so expanding a paused view preserves the decoded frame.
    const expand = figure.querySelector('.viewer-expand');
    const close = figure.querySelector('.viewer-close');
    const background = document.querySelectorAll('.site-header, .skip-link, .site-footer, .breadcrumb, .page-head-copy, .page-body');
    const setExpanded = open => {
      for (const element of background) element.inert = open;
      if (open) {
        figure.setAttribute('role', 'dialog');
        figure.setAttribute('aria-modal', 'true');
        figure.setAttribute('aria-labelledby', 'viewer-title');
      } else {
        figure.removeAttribute('role');
        figure.removeAttribute('aria-modal');
        figure.removeAttribute('aria-labelledby');
      }
      (open ? close : expand).focus({ preventScroll: true });
    };
    expand.addEventListener('click', () => setExpanded(true));
    close.addEventListener('click', () => setExpanded(false));
    figure.addEventListener('keydown', event => {
      if (event.key === 'Escape' && figure.hasAttribute('aria-modal')) setExpanded(false);
    });
    cleanups.push(() => {
      if (figure.hasAttribute('aria-modal')) setExpanded(false);
    });
  }
  const onSwitch = event => {
    const button = event.target.closest('[data-view]');
    const figure = button?.closest('.page-media');
    if (!figure) return;
    for (const other of figure.querySelectorAll('[data-view]')) {
      other.setAttribute('aria-pressed', String(other === button));
    }
    for (const view of figure.querySelectorAll('[data-scrub]')) {
      view.hidden = view.dataset.scrub !== button.dataset.view;
      syncs.get(view)();
    }
    for (const still of figure.closest('.showcase').querySelectorAll('[data-still-view]')) {
      still.hidden = still.dataset.stillView !== button.dataset.view;
    }
  };
  document.addEventListener('click', onSwitch);
  cleanups.push(() => document.removeEventListener('click', onSwitch));
  return () => {
    cleanups.forEach(cleanup => cleanup());
  };
}

/** Point the title, description, canonical URL, social tags and structured data at a page. */
function updateHead(page) {
  const set = (selector, attribute, value) => document.head.querySelector(selector)?.setAttribute(attribute, value);
  const url = renderer.siteUrl + (page.canonical || '/');
  document.title = page.fullTitle;
  set('meta[name="description"]', 'content', page.description);
  set('meta[property="og:title"]', 'content', page.fullTitle);
  set('meta[property="og:description"]', 'content', page.description);
  set('meta[property="og:url"]', 'content', url);
  set('meta[property="og:image"]', 'content', page.preview.url);
  set('meta[property="og:image:alt"]', 'content', page.preview.alt);
  set('link[rel="canonical"]', 'href', url);
  set('meta[name="robots"]', 'content', page.noindex ? 'noindex' : 'index, follow');
  const data = document.getElementById('structured-data');
  if (data) data.textContent = JSON.stringify(page.data);
}

/** Keep one active model link while the two stills dissolve in place. */
function crossfadeHero(previous, next) {
  previous.inert = true;
  previous.after(next);
  const timing = { duration: 660, easing: 'ease-in-out' };
  const fade = previous.animate({ opacity: [1, 0] }, { ...timing, fill: 'forwards' });
  next.animate({ opacity: [0, 1] }, { ...timing, delay: 240, fill: 'backwards' });
  fade.onfinish = () => {
    previous.remove();
    fade.cancel();
    previous.inert = false;
  };
}

/** Swap whole links so each still retains its crop, description and destination. */
function setupHero() {
  const template = document.querySelector('#hero-views');
  if (!template) return () => {};
  const hero = template.parentElement;
  const views = [...template.content.children];
  let current = views[0];
  const firstImage = current.querySelector('img');
  template.replaceWith(current);

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = new AbortController();
  const { signal } = controls;
  let visible = false;
  let index = 0;
  let timer;
  const sync = () => {
    clearTimeout(timer);
    if (signal.aborted || !visible || !firstImage.complete || document.hidden || motion.matches ||
        navigator.connection?.saveData || hero.matches(':focus-within')) return;

    // Load only one view ahead. Keep the current still until the next is ready.
    const nextIndex = (index + 1) % views.length;
    const next = views[nextIndex];
    if (next.ownerDocument !== document) document.adoptNode(next);
    const image = next.querySelector('img');
    timer = setTimeout(() => {
      if (image.complete) {
        index = nextIndex;
        if (image.naturalWidth && next !== current) {
          crossfadeHero(current, next);
          current = next;
        }
      }
      sync();
    }, 7500);
  };
  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).isIntersecting;
    sync();
  });
  // Start the timer after the opening image loads, even on slow connections.
  firstImage.addEventListener('load', sync, { once: true, signal });
  firstImage.addEventListener('error', sync, { once: true, signal });
  observer.observe(hero);
  document.addEventListener('visibilitychange', sync, { signal });
  motion.addEventListener('change', sync, { signal });
  hero.addEventListener('focusin', sync, { signal });
  hero.addEventListener('focusout', sync, { signal });
  return () => {
    clearTimeout(timer);
    observer.disconnect();
    controls.abort();
  };
}

/** Render the current route, refresh controls, and optionally move keyboard focus. */
async function renderPage({ moveFocus = false } = {}) {
  // Route on pathname alone; query strings and fragments do not select pages.
  const path = location.pathname.replace(/\/index\.html$/, '/').replace(/\/+$/, '') || '/';
  // Keep the exported DOM and its in-flight media. A filtered catalog needs
  // fresh markup, as do client-side navigations and the local preview shell.
  const reuse = !renderedLocation && main.dataset.path === path && !(path === '/models' && location.search);
  // Prerendered pages only need the catalog and its renderer on navigation.
  // The catalog itself uses the search helpers even on an unfiltered visit.
  const request = ++navigation;
  if (!renderer && (!reuse || path === '/models')) {
    const destination = location.pathname + location.search;
    renderer = await import('./render.js');
    // A second click or Back can supersede the first module request.
    if (navigation !== request || destination !== location.pathname + location.search) return;
  }
  const query = new URLSearchParams(location.search);
  if (path === '/models' && query.has('task') && !renderer.tasks.includes(query.get('task'))) {
    query.delete('task');
    history.replaceState({}, '', `${location.pathname}${query.size ? `?${query}` : ''}${location.hash}`);
  }
  renderedLocation = location.pathname + location.search;
  disposeHero();
  disposeAutoplayLoops();
  disposeScrubs();
  const page = reuse ? null : renderer.route(path, location.search);
  if (page) {
    main.innerHTML = page.body;
    updateHead(page);
  }
  disposeHero = setupHero();
  const sections = document.querySelector('.mcp-sections');
  if (sections) sections.open = !matchMedia('(max-width: 1068px)').matches;
  filterCatalog();
  if (!reuse || location.search) observePreviews();
  disposeAutoplayLoops = setupAutoplayLoops();
  disposeScrubs = setupScrubs();
  for (const link of document.querySelectorAll('.site-header a[data-route]:not(.brand)')) {
    const linkPath = link.pathname.replace(/\/+$/, '') || '/';
    const current = page?.noindex ? null
      : path === linkPath ? 'page'
        : linkPath !== '/' && path.startsWith(`${linkPath}/`) ? 'true' : null;
    if (current) link.setAttribute('aria-current', current);
    else link.removeAttribute('aria-current');
  }
  closeMenu();
  if (moveFocus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  scrollToFragment(moveFocus);
}

/** Reach fragment links after rendering, including links to the current section. */
function scrollToFragment(moveFocus = false) {
  const fragment = location.hash && document.getElementById(location.hash.slice(1));
  if (fragment) {
    if (fragment.id === 'downloads') selectDownloads();
    if (fragment.id === 'connect-agent') fragment.querySelector('[value="agent"]').checked = true;
    fragment.scrollIntoView();
    if (moveFocus) fragment.focus({ preventScroll: true });
  }
}

// A Weights link should land on the download links even when the hash is unchanged.
function selectDownloads() {
  const download = document.querySelector('.metric-switch [value="download"]');
  if (download) download.checked = true;
}

// Interaction

/** Copy a command, or select it for manual copying when clipboard access fails. */
async function copyCommand(button) {
  const code = document.getElementById(button.dataset.copy);
  try {
    await navigator.clipboard.writeText(code.textContent);
    showCopyResult(button, 'Copied', button.dataset.copy === 'article-bibtex' ? 'Citation copied.' : 'Command copied.');
  } catch {
    // The citation is collapsed until manual selection is needed.
    code.classList.add('manual-copy');
    getSelection().selectAllChildren(code);
    showCopyResult(button, 'Selected', 'Automatic copying failed. The text is selected for manual copying.');
  }
}

/** Announce copy feedback and restore the button label after a short delay. */
function showCopyResult(button, label, message) {
  announcer.textContent = message;
  button.dataset.copyLabel ??= button.textContent;
  button.textContent = label;
  clearTimeout(copyResets.get(button));
  copyResets.set(button, setTimeout(() => { button.textContent = button.dataset.copyLabel; }, 2000));
  clearTimeout(announcerReset);
  announcerReset = setTimeout(() => { announcer.textContent = ''; }, 2000);
}

/** Activate a quick-start tab and display its corresponding command. */
function selectStep(tab) {
  for (const other of tab.parentElement.querySelectorAll('[role="tab"]')) {
    other.setAttribute('aria-selected', String(other === tab));
    other.tabIndex = other === tab ? 0 : -1;
  }
  const panel = document.getElementById(tab.getAttribute('aria-controls'));
  panel.setAttribute('aria-labelledby', tab.id);
  panel.querySelector('code').textContent = tab.dataset.command;
}

await renderPage();

document.addEventListener('click', event => {
  if (event.target.closest('a[href="#downloads"]')) selectDownloads();
  const link = event.target.closest('a[data-route]');
  if (link && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    if (location.pathname !== link.pathname || location.search !== link.search || location.hash !== link.hash) {
      history.pushState({}, '', `${link.pathname}${link.search}${link.hash}`);
      renderPage({ moveFocus: true });
    } else {
      closeMenu();
      main.focus({ preventScroll: true });
      scrollToFragment(true);
    }
    return;
  }
  const copy = event.target.closest('[data-copy]');
  if (copy) copyCommand(copy);
  const step = event.target.closest('[data-step]');
  if (step) selectStep(step);
});

document.addEventListener('keydown', event => {
  if (event.target.matches('[role="tab"]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault();
    const tabs = [...event.target.parentElement.querySelectorAll('[role="tab"]')];
    const index = tabs.indexOf(event.target);
    const next = {
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    selectStep(tabs[next]);
    tabs[next].focus();
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'model-search') filterCatalog({ updateQuery: true });
  if (event.target.matches('[data-comparison-slider]')) {
    // Keep the wipe aligned with the native range control for touch and keyboard input.
    event.target.parentElement.style.setProperty('--comparison-position', `${event.target.valueAsNumber}%`);
  }
});

document.addEventListener('change', event => {
  const control = event.target;
  if (control.name === 'method' && control.closest('.setup-run')) {
    // A reload or a shared setup URL should open the selected instructions.
    const fragment = control.value === 'agent' ? '#connect-agent' : '';
    history.replaceState(history.state, '', location.pathname + location.search + fragment);
    return;
  }
  if (control.id === 'catalog-task') {
    // Setting RadioNodeList.value to the empty "All tasks" value can leave
    // the previous radio checked, so select the matching input directly.
    const radios = control.form.elements.namedItem('task');
    [...radios].find(radio => radio.value === control.value).checked = true;
  } else if (control.name === 'task') {
    document.querySelector('#catalog-task').value = control.value;
  } else if (control.name === 'view') {
    const sizes = renderer.portraitSizes(control.value === 'list');
    for (const source of document.querySelectorAll('.catalog-thumb source[sizes]')) source.sizes = sizes;
  } else {
    return;
  }
  filterCatalog({ updateQuery: true });
});

document.addEventListener('submit', event => event.preventDefault());

window.addEventListener('hashchange', () => {
  if (location.hash === '#connect-agent') scrollToFragment();
});

// Fragment-only changes, such as the skip link, keep the rendered page.
window.addEventListener('popstate', () => {
  if (location.pathname + location.search !== renderedLocation) renderPage({ moveFocus: true });
});
