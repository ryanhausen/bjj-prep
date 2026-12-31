import rawGuide from './assets/gray-white-belt.yaml?raw';

export interface GuideItem {
  name: string;
  qualifier?: string;
  url?: string;
}

export interface GuideCategory {
  key: string;
  label: string;
  items: GuideItem[];
}

export interface GuidePosition {
  name: string;
  slug: string;
  categories: GuideCategory[];
}

export interface BeltGuide {
  title: string;
  positions: GuidePosition[];
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatCategoryLabel(key: string): string {
  return key
    .split('_')
    .filter(Boolean)
    .map((word) => {
      if (word.toLowerCase() === 'and') return '&';
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function parseBeltGuide(source: string): BeltGuide {
  const lines = source.split(/\r?\n/);
  let title = 'BJJ Promotion Test Guide';
  const positions: GuidePosition[] = [];

  let currentPosition: GuidePosition | null = null;
  let currentCategory: GuideCategory | null = null;
  let currentItem: GuideItem | null = null;

  for (const rawLine of lines) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) {
      continue;
    }

    const titleMatch = rawLine.match(/^title:\s*(.+)$/);
    if (titleMatch) {
      title = titleMatch[1].trim();
      continue;
    }

    const positionMatch = rawLine.match(/^\s{2}-\s+position:\s*(.+)$/);
    if (positionMatch) {
      const name = positionMatch[1].trim();
      currentPosition = {
        name,
        slug: slugify(name),
        categories: [],
      };
      positions.push(currentPosition);
      currentCategory = null;
      currentItem = null;
      continue;
    }

    const categoryMatch = rawLine.match(/^\s{4}([a-z0-9_]+):\s*$/i);
    if (categoryMatch && currentPosition) {
      const key = categoryMatch[1].trim();
      currentCategory = {
        key,
        label: formatCategoryLabel(key),
        items: [],
      };
      currentPosition.categories.push(currentCategory);
      currentItem = null;
      continue;
    }

    const objectItemStart = rawLine.match(/^\s{6}-\s+name:\s*(.+)$/);
    if (objectItemStart && currentCategory) {
      currentItem = { name: objectItemStart[1].trim() };
      currentCategory.items.push(currentItem);
      continue;
    }

    const objectItemPosition = rawLine.match(/^\s{8}position:\s*(.+)$/);
    if (objectItemPosition && currentItem) {
      currentItem.qualifier = objectItemPosition[1].trim();
      continue;
    }

    const itemUrlMatch = rawLine.match(/^\s{8}url:\s*(.+)$/);
    if (itemUrlMatch && currentItem) {
      currentItem.url = itemUrlMatch[1].trim();
      continue;
    }

    const stringItemMatch = rawLine.match(/^\s{6}-\s+(.+)$/);
    if (stringItemMatch && currentCategory) {
      currentItem = { name: stringItemMatch[1].trim() };
      currentCategory.items.push(currentItem);
      continue;
    }
  }

  return { title, positions };
}

export const BELT_GUIDE: BeltGuide = parseBeltGuide(rawGuide);
