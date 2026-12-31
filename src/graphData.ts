import { BELT_GUIDE, type BeltGuide } from './beltGuide';

export type NodeKind = 'position' | 'category' | 'technique';
export type EdgeKind = 'contains' | 'shared';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  qualifier?: string;
  url?: string;
  positionSlug: string;
  positionName: string;
  categoryKey?: string;
  categoryLabel?: string;
  colorIndex: number;
  /** Number of descendants for sizing */
  count: number;
  /** Normalized canonical key used to link identical techniques across positions */
  canonicalKey: string;
  /** Searchable text */
  searchText: string;
  /** Layout coordinates (mutated by layout engine) */
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
}

export interface GraphModel {
  title: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  nodeById: Map<string, GraphNode>;
  neighborsById: Map<string, Set<string>>;
  positions: Array<{
    slug: string;
    name: string;
    colorIndex: number;
    categoryCount: number;
    techniqueCount: number;
  }>;
  sharedGroups: Map<string, string[]>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeTechniqueKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(the|to|of)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

export function buildGraphModel(guide: BeltGuide = BELT_GUIDE): GraphModel {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeById = new Map<string, GraphNode>();
  const neighborsById = new Map<string, Set<string>>();
  const sharedGroups = new Map<string, string[]>();
  const positions: GraphModel['positions'] = [];

  const addNeighbor = (a: string, b: string) => {
    let setA = neighborsById.get(a);
    if (!setA) {
      setA = new Set();
      neighborsById.set(a, setA);
    }
    setA.add(b);

    let setB = neighborsById.get(b);
    if (!setB) {
      setB = new Set();
      neighborsById.set(b, setB);
    }
    setB.add(a);
  };

  guide.positions.forEach((pos, posIndex) => {
    const posId = `pos:${pos.slug}`;
    const techniqueCount = pos.categories.reduce(
      (sum, cat) => sum + cat.items.length,
      0,
    );

    const posNode: GraphNode = {
      id: posId,
      kind: 'position',
      label: pos.name,
      positionSlug: pos.slug,
      positionName: pos.name,
      colorIndex: posIndex,
      count: techniqueCount,
      canonicalKey: normalizeTechniqueKey(pos.name),
      searchText: `${pos.name} position neighborhood`.toLowerCase(),
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 28,
    };

    nodes.push(posNode);
    nodeById.set(posId, posNode);
    positions.push({
      slug: pos.slug,
      name: pos.name,
      colorIndex: posIndex,
      categoryCount: pos.categories.length,
      techniqueCount,
    });

    pos.categories.forEach((cat) => {
      const catId = `cat:${pos.slug}:${cat.key}`;
      const catNode: GraphNode = {
        id: catId,
        kind: 'category',
        label: cat.label,
        positionSlug: pos.slug,
        positionName: pos.name,
        categoryKey: cat.key,
        categoryLabel: cat.label,
        colorIndex: posIndex,
        count: cat.items.length,
        canonicalKey: normalizeTechniqueKey(cat.label),
        searchText: `${pos.name} ${cat.label} category`.toLowerCase(),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 17,
      };

      nodes.push(catNode);
      nodeById.set(catId, catNode);
      edges.push({
        id: `${posId}->${catId}`,
        source: posId,
        target: catId,
        kind: 'contains',
      });
      addNeighbor(posId, catId);

      cat.items.forEach((item, itemIdx) => {
        const displayQualifier = item.qualifier ? ` (${item.qualifier})` : '';
        const itemSlug = slugify(
          item.qualifier ? `${item.name}-${item.qualifier}` : item.name,
        );
        const techId = `tech:${pos.slug}:${cat.key}:${itemSlug}-${itemIdx}`;
        const canonicalKey = normalizeTechniqueKey(item.name);

        const techNode: GraphNode = {
          id: techId,
          kind: 'technique',
          label: item.name,
          qualifier: item.qualifier,
          url: item.url,
          positionSlug: pos.slug,
          positionName: pos.name,
          categoryKey: cat.key,
          categoryLabel: cat.label,
          colorIndex: posIndex,
          count: 1,
          canonicalKey,
          searchText:
            `${item.name}${displayQualifier} ${pos.name} ${cat.label}`.toLowerCase(),
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          radius: 9.5,
        };

        nodes.push(techNode);
        nodeById.set(techId, techNode);
        edges.push({
          id: `${catId}->${techId}`,
          source: catId,
          target: techId,
          kind: 'contains',
        });
        addNeighbor(catId, techId);

        const group = sharedGroups.get(canonicalKey) ?? [];
        group.push(techId);
        sharedGroups.set(canonicalKey, group);
      });
    });
  });

  // Add subtle cross-neighborhood edges between techniques with the same name
  // appearing in different positions (like Armbar, Triangle, Kimura, Knee Cut).
  const seenPairs = new Set<string>();
  sharedGroups.forEach((ids) => {
    if (ids.length < 2) return;
    // Connect sequentially within the same canonical group to avoid visual clutter
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const nodeA = nodeById.get(ids[i]);
        const nodeB = nodeById.get(ids[j]);
        if (!nodeA || !nodeB) continue;
        if (nodeA.positionSlug === nodeB.positionSlug && nodeA.categoryKey === nodeB.categoryKey) {
          continue;
        }
        const pairKey = [nodeA.id, nodeB.id].sort().join('<>');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        edges.push({
          id: `shared:${pairKey}`,
          source: nodeA.id,
          target: nodeB.id,
          kind: 'shared',
        });
        addNeighbor(nodeA.id, nodeB.id);
      }
    }
  });

  return {
    title: guide.title,
    nodes,
    edges,
    nodeById,
    neighborsById,
    positions,
    sharedGroups,
  };
}
