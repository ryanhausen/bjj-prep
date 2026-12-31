import type { GraphNode } from './graphData';

export interface SiteIndexEntry {
  title: string;
  url: string;
  markdown: string;
}

interface SiteIndexResponse {
  name?: string;
  pages?: SiteIndexEntry[];
}

export interface BjjGraphVideo {
  title: string;
  duration?: string;
  url: string;
  youtubeId: string;
  startSeconds?: number;
}

export interface BjjGraphArticle {
  entry: SiteIndexEntry;
  summary: string;
  sections: Array<{ heading: string; bullets: string[]; body: string[] }>;
  rawMarkdown: string;
}

const SITE_INDEX_URL = 'https://bjjgraph.org/site-index.json';

let siteIndexPromise: Promise<SiteIndexEntry[]> | null = null;
const markdownCache = new Map<string, Promise<string>>();

/** Alias table to help belt-guide shorthand match canonical bjjgraph.org slugs */
const POSITION_ALIASES: Record<string, string[]> = {
  back: ['Positions/Back-Control', 'Back-Control'],
  'half-guard': ['Positions/Half-Guard', 'Half-Guard'],
  'closed-guard': ['Positions/Closed-Guard', 'Closed-Guard'],
  'collar-sleeve-guard': ['Positions/Collar-Sleeve-Guard', 'Collar-Sleeve-Guard'],
  'side-control': ['Positions/Side-Control', 'Side-Control'],
  mount: ['Positions/Mount', 'Mount'],
  takedowns: ['Transitions/Takedown', 'Positions/Standing', 'Positions/Clinch'],
};

const TECHNIQUE_ALIASES: Record<string, string> = {
  armbar: 'armbar',
  triangle: 'triangle-choke',
  'rear-naked-choke': 'rear-naked-choke',
  kimura: 'kimura',
  americana: 'americana',
  omoplata: 'omoplata',
  'cross-collar': 'cross-collar-choke',
  'x-choke': 'cross-collar-choke',
  'bow-and-arrow': 'bow-and-arrow-choke',
  'loop-choke': 'loop-choke',
  'straight-armbar': 'straight-armbar',
  'choi-bar': 'choi-bar',
  'spin-around-armbar': 'armbar',
  'same-side-armbar': 'armbar',
  scissor: 'scissor-sweep',
  pendulum: 'pendulum-sweep',
  flower: 'flower-sweep',
  'hip-bump': 'hip-bump-sweep',
  hook: 'hook-sweep',
  sickle: 'sickle-sweep',
  'double-hook': 'double-hook',
  overhead: 'overhead-sweep',
  'knee-cut': 'knee-cut-pass',
  'leg-drag': 'leg-drag-pass',
  'back-step': 'backstep-pass',
  'back-step-pass': 'backstep-pass',
  'stack-pass': 'stack-pass',
  'over-under-pass': 'over-under-pass',
  'long-step': 'long-step-pass',
  'hip-switch': 'hip-switch-pass',
  'single-leg': 'single-leg-takedown',
  'double-leg': 'double-leg-takedown',
  snapdown: 'snapdown',
  'knee-pick': 'knee-pick',
  'ankle-pick': 'ankle-pick',
  'koshi-guruma': 'koshi-guruma',
  'o-goshi': 'o-goshi',
  'hiza-guruma': 'hiza-guruma',
  'sasae-tsurikomi-ashi': 'sasae-tsurikomi-ashi',
  'hip-escape': 'hip-escape',
  'ghost-escape': 'ghost-escape',
  'trap-and-roll': 'trap-and-roll',
  'chair-sit': 'chair-sit',
  'arm-drag-to-back': 'arm-drag',
  'arm-drag-to-the-back': 'arm-drag',
  dogfight: 'dogfight',
  'dogfight-sweep': 'dogfight',
  'deep-half-sweep': 'deep-half',
  'octopus-sweep': 'octopus',
  'taking-the-back': 'back-take',
  'moving-to-mount': 'mount',
  'moving-to-north-south': 'north-south',
  'knee-on-belly': 'knee-on-belly',
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function loadSiteIndex(): Promise<SiteIndexEntry[]> {
  if (!siteIndexPromise) {
    siteIndexPromise = fetch(SITE_INDEX_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<SiteIndexResponse>;
      })
      .then((data) => (Array.isArray(data.pages) ? data.pages : []))
      .catch((err) => {
        siteIndexPromise = null;
        throw err;
      });
  }
  return siteIndexPromise;
}

function getPathFromUrl(url: string): string {
  try {
    return new URL(url).pathname.replace(/^\/+|\/+$/g, '');
  } catch {
    return '';
  }
}

export function sanitizeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function matchGraphNodeToBjjGraph(
  node: GraphNode,
  pages: SiteIndexEntry[],
): SiteIndexEntry | null {
  if (pages.length === 0) return null;

  if (node.kind === 'position') {
    const aliases = POSITION_ALIASES[node.positionSlug] ?? [node.positionSlug];
    for (const alias of aliases) {
      const exact = pages.find(
        (p) => getPathFromUrl(p.url).toLowerCase() === alias.toLowerCase(),
      );
      if (exact) return exact;
    }
    const partial = pages.find((p) =>
      getPathFromUrl(p.url).toLowerCase().startsWith(`positions/${node.positionSlug}`),
    );
    return partial ?? null;
  }

  if (node.kind === 'category') {
    // Prefer the parent position page for category neighborhoods
    const aliases = POSITION_ALIASES[node.positionSlug] ?? [node.positionSlug];
    for (const alias of aliases) {
      const exact = pages.find(
        (p) => getPathFromUrl(p.url).toLowerCase() === alias.toLowerCase(),
      );
      if (exact) return exact;
    }
    return null;
  }

  const rawSlug = slugify(node.label);
  const targetSlug = TECHNIQUE_ALIASES[rawSlug] ?? rawSlug;
  const posKey = node.positionSlug.replace(/-guard$/, '');
  const qualifierSlug = node.qualifier ? slugify(node.qualifier) : '';

  let best: SiteIndexEntry | null = null;
  let bestScore = 0;

  for (const page of pages) {
    const path = getPathFromUrl(page.url).toLowerCase();
    const parts = path.split('/');
    const baseSlug = parts[1] ?? parts[0] ?? '';
    const titleLower = page.title.toLowerCase();
    let score = 0;

    if (baseSlug === targetSlug) score += 100;
    else if (baseSlug === rawSlug) score += 95;
    else if (baseSlug.includes(targetSlug) && targetSlug.length >= 4) score += 60;
    else if (path.includes(targetSlug) && targetSlug.length >= 5) score += 45;
    else if (titleLower.includes(node.label.toLowerCase()) && node.label.length >= 4) {
      score += 40;
    }

    if (score === 0) continue;

    // Prefer exact position context (e.g. /from-Mount, /from-Closed-Guard)
    if (path.includes(node.positionSlug)) score += 28;
    else if (posKey.length >= 4 && path.includes(posKey)) score += 18;

    if (qualifierSlug && path.includes(qualifierSlug)) score += 14;

    // Prefer shorter canonical overview pages when no position-specific match
    if (parts.length === 2) score += 10;
    if (node.categoryKey === 'submissions' && parts[0] === 'submissions') score += 12;
    if (
      (node.categoryKey === 'passes' ||
        node.categoryKey === 'sweeps' ||
        node.categoryKey === 'sweeps_and_transitions' ||
        node.categoryKey === 'transitions' ||
        node.categoryKey === 'escapes' ||
        node.categoryKey === 'takedowns' ||
        node.categoryKey === 'back_takes') &&
      parts[0] === 'transitions'
    ) {
      score += 12;
    }

    // Slightly penalize defender pages when browsing attacker-centric techniques
    if (path.endsWith('/defender')) score -= 6;

    if (score > bestScore) {
      bestScore = score;
      best = page;
    }
  }

  return bestScore >= 40 ? best : null;
}

export function getBjjGraphSearchUrl(node: GraphNode): string {
  if (node.kind === 'position') {
    const alias = POSITION_ALIASES[node.positionSlug]?.[0];
    if (alias) return `https://bjjgraph.org/${alias}`;
  }
  return `https://bjjgraph.org/?q=${encodeURIComponent(node.label)}`;
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\(<([^>]+)>\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function getEntryForUrl(
  url: string,
  pages: SiteIndexEntry[],
): SiteIndexEntry {
  const safeUrl = sanitizeHttpUrl(url);
  const targetPath = safeUrl ? getPathFromUrl(safeUrl).toLowerCase() : '';
  if (targetPath) {
    const matched = pages.find(
      (p) => getPathFromUrl(p.url).toLowerCase() === targetPath,
    );
    if (matched) return matched;
  }

  let markdown = '';
  if (safeUrl) {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (host === 'bjjgraph.org' && cleanPath) {
      markdown = `https://bjjgraph.org/markdown/${cleanPath}.md`;
    }
  }

  return {
    title: '',
    url: safeUrl ?? '',
    markdown,
  };
}

function isAkaLine(cleaned: string): boolean {
  return /^(also known as|aka)\s*:/i.test(cleaned);
}

function isMetadataLine(cleaned: string): boolean {
  return (
    /^(source|from position|other side|success rate)\s*:/i.test(cleaned) ||
    /^play as attacker\b/i.test(cleaned)
  );
}

function parseTimeParam(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const match = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return undefined;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = match[2] ? Number(match[2]) : 0;
  const seconds = match[3] ? Number(match[3]) : 0;
  const total = hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

function parseYouTubeUrl(
  rawUrl: string,
): { youtubeId: string; startSeconds?: number } | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    let youtubeId = '';

    if (host === 'youtu.be') {
      youtubeId = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        youtubeId = parsed.searchParams.get('v') ?? '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts[0] === 'embed' || parts[0] === 'shorts') {
          youtubeId = parts[1] ?? '';
        }
      }
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(youtubeId)) return null;
    const startSeconds =
      parseTimeParam(parsed.searchParams.get('t')) ??
      parseTimeParam(parsed.searchParams.get('start'));

    return startSeconds ? { youtubeId, startSeconds } : { youtubeId };
  } catch {
    return null;
  }
}

export function extractVideos(rawMarkdown: string): BjjGraphVideo[] {
  const lines = rawMarkdown.split(/\r?\n/);
  const videos: BjjGraphVideo[] = [];
  const seen = new Set<string>();
  let inFilmStudy = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('## ')) {
      const heading = line.replace(/^##\s+/, '').trim().toLowerCase();
      inFilmStudy = heading.includes('film study');
      continue;
    }

    if (!inFilmStudy) continue;

    const linkPattern = /\[([^\]]*)\]\((?:<([^>]+)>|([^)\s]+))\)/g;
    const matches = Array.from(line.matchAll(linkPattern));
    if (matches.length === 0) continue;

    let prevEnd = 0;
    for (const linkMatch of matches) {
      const linkStart = linkMatch.index ?? 0;
      const linkEnd = linkStart + linkMatch[0].length;
      const segment = line.slice(prevEnd, linkStart);
      prevEnd = linkEnd;

      const rawLabel = (linkMatch[1] ?? '').trim();
      const url = (linkMatch[2] ?? linkMatch[3] ?? '').trim();
      const yt = parseYouTubeUrl(url);
      if (!yt) continue;

      const key = `${yt.youtubeId}:${yt.startSeconds ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const boldMatches = Array.from(segment.matchAll(/\*\*([^*]+)\*\*/g));
      const boldTitle = boldMatches[boldMatches.length - 1]?.[1]?.trim();
      const usableLabel =
        rawLabel && !/^https?:\/\//i.test(rawLabel) ? stripInlineMarkdown(rawLabel) : '';
      const durationMatch = segment.match(/\b(\d+:\d{2}(?::\d{2})?)\b/);

      videos.push({
        title: boldTitle || usableLabel || 'Instructional video',
        duration: durationMatch ? durationMatch[1] : undefined,
        url,
        youtubeId: yt.youtubeId,
        startSeconds: yt.startSeconds,
      });
    }
  }

  return videos;
}

export function extractHowItWorks(rawMarkdown: string): string[] {
  const lines = rawMarkdown.split(/\r?\n/);
  const introParagraphs: string[] = [];
  const howItWorksParagraphs: string[] = [];
  let inHeadingSection = false;
  let inHowItWorksSection = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('# ')) continue;

    if (line.startsWith('## ')) {
      const heading = line.replace(/^##\s+/, '').trim().toLowerCase();
      inHeadingSection = true;
      inHowItWorksSection = heading.includes('how it works');
      continue;
    }

    if (line.startsWith('|') || line.startsWith('- ') || line.startsWith('* ')) {
      if (line.startsWith('*Also known as:')) continue;
      if (!inHowItWorksSection) continue;
    }

    const cleaned = stripInlineMarkdown(line);
    if (!cleaned || isAkaLine(cleaned) || isMetadataLine(cleaned)) continue;

    if (inHowItWorksSection) {
      howItWorksParagraphs.push(cleaned);
    } else if (!inHeadingSection) {
      introParagraphs.push(cleaned);
    }
  }

  return howItWorksParagraphs.length > 0
    ? howItWorksParagraphs
    : introParagraphs;
}

export function parseArticleMarkdown(
  entry: SiteIndexEntry,
  rawMarkdown: string,
): BjjGraphArticle {
  const lines = rawMarkdown.split(/\r?\n/);
  const introLines: string[] = [];
  const sections: BjjGraphArticle['sections'] = [];
  let current: BjjGraphArticle['sections'][number] | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('# ')) continue;
    if (line.startsWith('Source:')) continue;

    if (line.startsWith('## ')) {
      current = {
        heading: line.replace(/^##\s+/, '').trim(),
        bullets: [],
        body: [],
      };
      sections.push(current);
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      const cleaned = stripInlineMarkdown(line.slice(2));
      if (current && cleaned) current.bullets.push(cleaned);
      continue;
    }

    const cleaned = stripInlineMarkdown(line);
    if (!cleaned || isAkaLine(cleaned)) continue;
    if (!current) {
      if (introLines.length < 2) introLines.push(cleaned);
    } else if (current.body.length < 3) {
      current.body.push(cleaned);
    }
  }

  return {
    entry,
    summary: introLines.join(' ').slice(0, 600),
    sections: sections
      .filter((s) => s.bullets.length > 0 || s.body.length > 0)
      .slice(0, 4),
    rawMarkdown,
  };
}

export async function fetchBjjGraphArticle(
  entry: SiteIndexEntry,
): Promise<BjjGraphArticle> {
  if (!entry.markdown) {
    throw new Error('No markdown URL available for this entry');
  }
  let promise = markdownCache.get(entry.markdown);
  if (!promise) {
    promise = fetch(entry.markdown)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .catch((err) => {
        markdownCache.delete(entry.markdown);
        throw err;
      });
    markdownCache.set(entry.markdown, promise);
  }
  const md = await promise;
  return parseArticleMarkdown(entry, md);
}
