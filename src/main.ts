import './style.css';
import {
  extractHowItWorks,
  extractVideos,
  fetchBjjGraphArticle,
  getBjjGraphSearchUrl,
  getEntryForUrl,
  loadSiteIndex,
  matchGraphNodeToBjjGraph,
  sanitizeHttpUrl,
  type BjjGraphVideo,
  type SiteIndexEntry,
} from './bjjGraphApi';
import { buildGraphModel, type GraphNode } from './graphData';
import { GraphView } from './graphView';

const THEME_STORAGE_KEY = 'bjj-prep:theme';

function mustGet<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const model = buildGraphModel();

const guideTitleEl = mustGet<HTMLElement>('guide-title');
const indexStatusEl = mustGet<HTMLElement>('index-status');
const searchInput = mustGet<HTMLInputElement>('graph-search');
const searchClearBtn = mustGet<HTMLButtonElement>('search-clear');
const themeToggleBtn = mustGet<HTMLButtonElement>('theme-toggle');
const themeIconEl = mustGet<HTMLElement>('theme-icon');
const positionChipsEl = mustGet<HTMLElement>('position-chips');
const graphCanvasEl = mustGet<HTMLElement>('graph-canvas');
const graphStatsEl = mustGet<HTMLElement>('graph-stats');
const sharedEdgeLabelEl = mustGet<HTMLElement>('shared-edge-label');

const toggleSharedBtn = mustGet<HTMLButtonElement>('toggle-shared');
const toggleLabelsBtn = mustGet<HTMLButtonElement>('toggle-labels');
const zoomInBtn = mustGet<HTMLButtonElement>('zoom-in');
const zoomOutBtn = mustGet<HTMLButtonElement>('zoom-out');
const fitViewBtn = mustGet<HTMLButtonElement>('fit-view');

const detailSheetEl = mustGet<HTMLElement>('detail-sheet');
const sheetKindBadgeEl = mustGet<HTMLElement>('sheet-kind-badge');
const sheetCloseBtn = mustGet<HTMLButtonElement>('sheet-close');
const sheetTitleEl = mustGet<HTMLElement>('sheet-title');
const sheetBreadcrumbsEl = mustGet<HTMLElement>('sheet-breadcrumbs');
const sheetExternalLinkEl = mustGet<HTMLAnchorElement>('sheet-external-link');
const sheetRelationsEl = mustGet<HTMLElement>('sheet-relations');
const sheetArticleContentEl = mustGet<HTMLElement>('sheet-article-content');

const nodeModalBackdropEl = mustGet<HTMLElement>('node-modal-backdrop');
const nodeModalEl = mustGet<HTMLElement>('node-modal');
const nodeModalBadgeEl = mustGet<HTMLElement>('node-modal-badge');
const nodeModalTitleEl = mustGet<HTMLElement>('node-modal-title');
const nodeModalCloseBtn = mustGet<HTMLButtonElement>('node-modal-close');
const nodeModalLinkEl = mustGet<HTMLAnchorElement>('node-modal-link');
const nodeModalContentEl = mustGet<HTMLElement>('node-modal-content');

guideTitleEl.textContent = model.title;

let siteIndex: SiteIndexEntry[] = [];
let activePositions = new Set(model.positions.map((p) => p.slug));
let showSharedEdges = true;
let showLabels = true;
let articleRequestId = 0;
let modalRequestId = 0;
let lastFocusedBeforeModal: HTMLElement | null = null;

// Theme initialization
function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.dataset.theme = theme;
  themeIconEl.textContent = theme === 'dark' ? 'light_mode' : 'dark_mode';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

const savedTheme = (() => {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
})();
applyTheme(savedTheme === 'light' ? 'light' : 'dark');

themeToggleBtn.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

// Graph view
const graphView = new GraphView(graphCanvasEl, model, {
  onSelect: (node) => {
    if (node?.url) {
      renderDetailSheet(null);
      openNodeModal(node);
    } else {
      closeNodeModal(false);
      renderDetailSheet(node);
    }
  },
});

const categoryCount = model.nodes.filter((n) => n.kind === 'category').length;
const techniqueCount = model.nodes.filter((n) => n.kind === 'technique').length;
const sharedEdgeCount = graphView.getEdgeCountByKind('shared');
graphStatsEl.textContent = `${model.positions.length} positions · ${categoryCount} categories · ${techniqueCount} techniques`;
sharedEdgeLabelEl.textContent = `Shared technique (${sharedEdgeCount} links)`;

// Position filter chips
function renderPositionChips(): void {
  positionChipsEl.innerHTML = '';

  const allSelected = activePositions.size === model.positions.length;
  const allChip = document.createElement('button');
  allChip.type = 'button';
  allChip.className = `m3-chip${allSelected ? ' selected' : ''}`;
  allChip.textContent = 'All Positions';
  allChip.addEventListener('click', () => {
    activePositions = new Set(model.positions.map((p) => p.slug));
    graphView.setActivePositions(activePositions);
    renderPositionChips();
    graphView.fitToView(true);
  });
  positionChipsEl.append(allChip);

  for (const pos of model.positions) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `m3-chip pos-tone-${pos.colorIndex}${
      activePositions.has(pos.slug) && !allSelected ? ' selected' : ''
    }`;
    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    const label = document.createElement('span');
    label.textContent = pos.name;
    const count = document.createElement('span');
    count.className = 'chip-count';
    count.textContent = String(pos.techniqueCount);
    chip.append(dot, label, count);

    chip.addEventListener('click', () => {
      if (activePositions.size === 1 && activePositions.has(pos.slug)) {
        // Clicking the sole focused position restores all
        activePositions = new Set(model.positions.map((p) => p.slug));
      } else {
        activePositions = new Set([pos.slug]);
      }
      graphView.setActivePositions(activePositions);
      renderPositionChips();
      graphView.fitToView(true);
    });

    positionChipsEl.append(chip);
  }
}

renderPositionChips();

// Search
searchInput.addEventListener('input', () => {
  const q = searchInput.value;
  searchClearBtn.classList.toggle('hidden', q.length === 0);
  graphView.setSearchQuery(q);
});

searchClearBtn.addEventListener('click', () => {
  searchInput.value = '';
  searchClearBtn.classList.add('hidden');
  graphView.setSearchQuery('');
  searchInput.focus();
});

// Controls
toggleSharedBtn.addEventListener('click', () => {
  showSharedEdges = !showSharedEdges;
  toggleSharedBtn.classList.toggle('active', showSharedEdges);
  toggleSharedBtn.setAttribute('aria-pressed', String(showSharedEdges));
  graphView.setShowSharedEdges(showSharedEdges);
});

toggleLabelsBtn.addEventListener('click', () => {
  showLabels = !showLabels;
  toggleLabelsBtn.classList.toggle('active', showLabels);
  toggleLabelsBtn.setAttribute('aria-pressed', String(showLabels));
  graphView.setShowLabels(showLabels);
});

zoomInBtn.addEventListener('click', () => graphView.zoomBy(1.22));
zoomOutBtn.addEventListener('click', () => graphView.zoomBy(0.82));
fitViewBtn.addEventListener('click', () => graphView.fitToView(true));
sheetCloseBtn.addEventListener('click', () => graphView.selectNode(null));
nodeModalCloseBtn.addEventListener('click', () => closeNodeModal());
nodeModalBackdropEl.addEventListener('click', (e) => {
  if (e.target === nodeModalBackdropEl) {
    closeNodeModal();
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  const target = e.target as HTMLElement | null;
  const typing =
    target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

  if (e.key === '/' && !typing) {
    e.preventDefault();
    searchInput.focus();
    return;
  }
  if (e.key === 'Escape') {
    if (!nodeModalBackdropEl.classList.contains('hidden')) {
      closeNodeModal();
      return;
    }
    if (document.activeElement === searchInput && searchInput.value) {
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      graphView.setSearchQuery('');
      return;
    }
    graphView.selectNode(null);
    return;
  }
  if (e.key === 'Tab' && !nodeModalBackdropEl.classList.contains('hidden')) {
    const focusables = Array.from(
      nodeModalEl.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey) {
      if (!active || !nodeModalEl.contains(active) || active === first) {
        e.preventDefault();
        last.focus();
      }
    } else if (!active || !nodeModalEl.contains(active) || active === last) {
      e.preventDefault();
      first.focus();
    }
    return;
  }
  if ((e.key === 'r' || e.key === 'R') && !typing) {
    graphView.fitToView(true);
  }
});

function closeNodeModal(clearSelection = true): void {
  const wasOpen = !nodeModalBackdropEl.classList.contains('hidden');
  modalRequestId += 1;
  nodeModalContentEl.innerHTML = '';
  nodeModalBackdropEl.classList.add('hidden');
  if (wasOpen) {
    const toRestore = lastFocusedBeforeModal;
    lastFocusedBeforeModal = null;
    if (clearSelection) {
      graphView.selectNode(null);
    }
    toRestore?.focus();
  }
}

function buildYouTubeEmbedUrl(video: BjjGraphVideo): string {
  const params = new URLSearchParams({ rel: '0' });
  if (video.startSeconds) {
    params.set('start', String(video.startSeconds));
  }
  return `https://www.youtube-nocookie.com/embed/${video.youtubeId}?${params.toString()}`;
}

function renderModalVideos(
  container: HTMLElement,
  videos: BjjGraphVideo[],
): void {
  if (videos.length === 0) return;

  const section = document.createElement('div');
  section.className = 'modal-video-section';

  const frameWrap = document.createElement('div');
  frameWrap.className = 'modal-video-frame';

  const iframe = document.createElement('iframe');
  iframe.title = videos[0].title;
  iframe.src = buildYouTubeEmbedUrl(videos[0]);
  iframe.loading = 'lazy';
  iframe.allow =
    'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  iframe.allowFullscreen = true;
  frameWrap.append(iframe);

  const meta = document.createElement('div');
  meta.className = 'modal-video-meta';

  const caption = document.createElement('span');
  caption.className = 'modal-video-caption';

  const watchLink = document.createElement('a');
  watchLink.className = 'modal-video-link';
  watchLink.target = '_blank';
  watchLink.rel = 'noopener noreferrer';
  watchLink.textContent = 'Watch on YouTube';

  meta.append(caption, watchLink);
  section.append(frameWrap, meta);

  const setActiveVideo = (index: number): void => {
    const video = videos[index];
    iframe.title = video.title;
    iframe.src = buildYouTubeEmbedUrl(video);
    caption.textContent = video.duration
      ? `${video.title} · ${video.duration}`
      : video.title;
    const safeVideoUrl = sanitizeHttpUrl(video.url);
    if (safeVideoUrl) {
      watchLink.href = safeVideoUrl;
      watchLink.classList.remove('hidden');
    } else {
      watchLink.removeAttribute('href');
      watchLink.classList.add('hidden');
    }
  };

  setActiveVideo(0);

  if (videos.length > 1) {
    const list = document.createElement('div');
    list.className = 'modal-video-list';

    const buttons: HTMLButtonElement[] = [];
    videos.forEach((video, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `modal-video-chip${idx === 0 ? ' is-active' : ''}`;
      btn.textContent = video.duration
        ? `${idx + 1}. ${video.title} (${video.duration})`
        : `${idx + 1}. ${video.title}`;
      btn.addEventListener('click', () => {
        buttons.forEach((b, i) => b.classList.toggle('is-active', i === idx));
        setActiveVideo(idx);
      });
      buttons.push(btn);
      list.append(btn);
    });

    section.append(list);
  }

  container.append(section);
}

async function openNodeModal(node: GraphNode): Promise<void> {
  if (!node.url) return;

  const wasHidden = nodeModalBackdropEl.classList.contains('hidden');
  if (wasHidden && document.activeElement instanceof HTMLElement) {
    lastFocusedBeforeModal = document.activeElement;
  }

  const safeUrl = sanitizeHttpUrl(node.url);
  const requestId = ++modalRequestId;
  nodeModalEl.className = `m3-modal pos-tone-${node.colorIndex}`;
  nodeModalBadgeEl.textContent = node.categoryLabel
    ? `${node.positionName} · ${node.categoryLabel}`
    : node.positionName;
  nodeModalTitleEl.textContent = node.qualifier
    ? `${node.label} (${node.qualifier})`
    : node.label;
  if (safeUrl) {
    nodeModalLinkEl.href = safeUrl;
    nodeModalLinkEl.classList.remove('hidden');
  } else {
    nodeModalLinkEl.removeAttribute('href');
    nodeModalLinkEl.classList.add('hidden');
  }
  nodeModalContentEl.innerHTML =
    '<p class="article-muted">Loading description from bjjgraph.org…</p>';
  nodeModalBackdropEl.classList.remove('hidden');
  if (wasHidden) {
    nodeModalCloseBtn.focus();
  }

  try {
    const entry = getEntryForUrl(node.url, siteIndex);
    const article = await fetchBjjGraphArticle(entry);
    if (requestId !== modalRequestId) return;

    const videos = extractVideos(article.rawMarkdown);
    const paragraphs = extractHowItWorks(article.rawMarkdown);
    nodeModalContentEl.innerHTML = '';

    renderModalVideos(nodeModalContentEl, videos);

    if (paragraphs.length === 0 && videos.length === 0) {
      const msg = document.createElement('p');
      msg.className = 'article-muted';
      msg.textContent =
        'No description available yet. Use the BJJ-Graph link above to view the full guide.';
      nodeModalContentEl.append(msg);
      return;
    }

    for (const text of paragraphs) {
      const p = document.createElement('p');
      p.textContent = text;
      nodeModalContentEl.append(p);
    }
  } catch {
    if (requestId !== modalRequestId) return;
    nodeModalContentEl.innerHTML =
      '<p class="article-muted">Could not load the description from bjjgraph.org right now. Use the BJJ-Graph link above to view it directly.</p>';
  }
}

// Detail side sheet
function renderRelationChips(
  heading: string,
  items: GraphNode[],
): void {
  sheetRelationsEl.classList.remove('hidden');
  sheetRelationsEl.innerHTML = '';

  const title = document.createElement('div');
  title.className = 'section-heading m3-label-large';
  title.textContent = heading;

  const list = document.createElement('div');
  list.className = 'relation-list';

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `relation-chip pos-tone-${item.colorIndex}`;
    const dot = document.createElement('span');
    dot.className = 'chip-dot';
    const text = document.createElement('span');
    text.textContent =
      item.kind === 'technique' && item.positionSlug !== undefined
        ? `${item.label}${item.qualifier ? ` (${item.qualifier})` : ''} · ${item.positionName}`
        : `${item.label} (${item.count})`;
    btn.append(dot, text);
    btn.addEventListener('click', () => {
      if (!activePositions.has(item.positionSlug)) {
        activePositions.add(item.positionSlug);
        graphView.setActivePositions(activePositions);
        renderPositionChips();
      }
      graphView.focusNode(item.id);
    });
    list.append(btn);
  }

  sheetRelationsEl.append(title, list);
}

async function renderDetailSheet(node: GraphNode | null): Promise<void> {
  if (!node) {
    articleRequestId += 1;
    detailSheetEl.classList.add('hidden');
    return;
  }

  detailSheetEl.className = `m3-side-sheet pos-tone-${node.colorIndex}`;
  sheetKindBadgeEl.textContent =
    node.kind === 'position'
      ? 'Position Neighborhood'
      : node.kind === 'category'
        ? 'Category Sub-neighborhood'
        : 'Technique Node';

  sheetTitleEl.textContent = node.qualifier
    ? `${node.label} (${node.qualifier})`
    : node.label;

  // Breadcrumbs
  sheetBreadcrumbsEl.innerHTML = '';
  const posNode = model.nodeById.get(`pos:${node.positionSlug}`);
  if (posNode && node.kind !== 'position') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'breadcrumb-link';
    btn.textContent = posNode.label;
    btn.addEventListener('click', () => graphView.focusNode(posNode.id));
    sheetBreadcrumbsEl.append(btn);
  }
  if (node.categoryKey && node.kind === 'technique') {
    const catNode = model.nodeById.get(`cat:${node.positionSlug}:${node.categoryKey}`);
    if (catNode) {
      const sep = document.createElement('span');
      sep.textContent = '›';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'breadcrumb-link';
      btn.textContent = catNode.label;
      btn.addEventListener('click', () => graphView.focusNode(catNode.id));
      sheetBreadcrumbsEl.append(sep, btn);
    }
  }

  // Relations
  sheetRelationsEl.classList.add('hidden');
  sheetRelationsEl.innerHTML = '';
  if (node.kind === 'position') {
    const categories = model.nodes.filter(
      (n) => n.kind === 'category' && n.positionSlug === node.positionSlug,
    );
    if (categories.length > 0) {
      renderRelationChips('Categories in this neighborhood', categories);
    }
  } else if (node.kind === 'category') {
    const techs = model.nodes.filter(
      (n) =>
        n.kind === 'technique' &&
        n.positionSlug === node.positionSlug &&
        n.categoryKey === node.categoryKey,
    );
    if (techs.length > 0) {
      renderRelationChips('Techniques in this category', techs);
    }
  } else {
    const sharedIds = (model.sharedGroups.get(node.canonicalKey) ?? []).filter(
      (id) => id !== node.id,
    );
    const sharedNodes = sharedIds
      .map((id) => model.nodeById.get(id))
      .filter((n): n is GraphNode => Boolean(n));
    if (sharedNodes.length > 0) {
      renderRelationChips('Also appears in', sharedNodes);
    }
  }

  // Match to bjjgraph.org
  const requestId = ++articleRequestId;
  const matched = node.url
    ? getEntryForUrl(node.url, siteIndex)
    : matchGraphNodeToBjjGraph(node, siteIndex);
  const targetUrl = sanitizeHttpUrl(
    matched?.url ? matched.url : getBjjGraphSearchUrl(node),
  );
  if (targetUrl) {
    sheetExternalLinkEl.href = targetUrl;
    sheetExternalLinkEl.classList.remove('hidden');
  } else {
    sheetExternalLinkEl.removeAttribute('href');
    sheetExternalLinkEl.classList.add('hidden');
  }

  if (!matched || !matched.markdown) {
    sheetArticleContentEl.innerHTML = '';
    const msg = document.createElement('p');
    msg.className = 'article-muted';
    msg.textContent =
      siteIndex.length === 0
        ? 'BJJ Graph index is still loading or unavailable. Use the button above to open bjjgraph.org.'
        : 'No direct page match found in the BJJ Graph index for this entry. Use the button above to search bjjgraph.org.';
    sheetArticleContentEl.append(msg);
    return;
  }

  sheetArticleContentEl.innerHTML = '<p class="article-muted">Loading live guide from bjjgraph.org…</p>';
  try {
    const article = await fetchBjjGraphArticle(matched);
    if (requestId !== articleRequestId) return;

    sheetArticleContentEl.innerHTML = '';
    if (article.summary) {
      const p = document.createElement('p');
      p.textContent = article.summary;
      sheetArticleContentEl.append(p);
    }

    for (const sec of article.sections) {
      const block = document.createElement('div');
      block.className = 'article-block';
      const h3 = document.createElement('h3');
      h3.textContent = sec.heading;
      block.append(h3);

      for (const line of sec.body) {
        const bp = document.createElement('p');
        bp.textContent = line;
        block.append(bp);
      }

      if (sec.bullets.length > 0) {
        const ul = document.createElement('ul');
        for (const bullet of sec.bullets.slice(0, 6)) {
          const li = document.createElement('li');
          li.textContent = bullet;
          ul.append(li);
        }
        block.append(ul);
      }

      sheetArticleContentEl.append(block);
    }
  } catch {
    if (requestId !== articleRequestId) return;
    sheetArticleContentEl.innerHTML =
      '<p class="article-muted">Could not fetch the live markdown guide right now. Use the button above to open it on bjjgraph.org.</p>';
  }
}

// Load BJJ Graph public index
loadSiteIndex()
  .then((pages) => {
    siteIndex = pages;
    indexStatusEl.textContent = `${pages.length} pages linked`;
    indexStatusEl.classList.add('is-online');
  })
  .catch(() => {
    indexStatusEl.textContent = 'Offline link mode';
    indexStatusEl.classList.add('is-offline');
  });
