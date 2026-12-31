import type { GraphEdge, GraphModel, GraphNode } from './graphData';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

interface HullInfo {
  x: number;
  y: number;
  r: number;
  colorIndex: number;
  label: string;
  positionSlug: string;
  categoryKey?: string;
}

export interface GraphViewCallbacks {
  onSelect: (node: GraphNode | null) => void;
}

export class GraphView {
  private readonly container: HTMLElement;
  private readonly model: GraphModel;
  private readonly callbacks: GraphViewCallbacks;

  private readonly svg: SVGSVGElement;
  private readonly viewport: SVGGElement;
  private readonly posHullLayer: SVGGElement;
  private readonly catHullLayer: SVGGElement;
  private readonly sharedEdgeLayer: SVGGElement;
  private readonly edgeLayer: SVGGElement;
  private readonly nodeLayer: SVGGElement;
  private readonly labelLayer: SVGGElement;

  private nodeEls = new Map<string, SVGGElement>();
  private edgeEls = new Map<string, SVGElement>();
  private posHullEls = new Map<string, SVGGElement>();
  private catHullEls = new Map<string, SVGGElement>();

  private tx = 0;
  private ty = 0;
  private scale = 0.72;
  private animFrame: number | null = null;

  private selectedId: string | null = null;
  private hoveredId: string | null = null;
  private searchQuery = '';
  private activePositions: Set<string>;
  private showSharedEdges = true;
  private showLabels = true;

  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private panOriginTx = 0;
  private panOriginTy = 0;
  private pointerMoved = false;

  private draggingNode: GraphNode | null = null;
  private dragStartWorldX = 0;
  private dragStartWorldY = 0;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragNodeOriginX = 0;
  private dragNodeOriginY = 0;
  private suppressNextSvgClick = false;

  constructor(
    container: HTMLElement,
    model: GraphModel,
    callbacks: GraphViewCallbacks,
  ) {
    this.container = container;
    this.model = model;
    this.callbacks = callbacks;
    this.activePositions = new Set(model.positions.map((p) => p.slug));

    this.svg = createSvgEl('svg', {
      class: 'graph-svg',
      role: 'img',
      'aria-label': 'Interactive BJJ technique neighborhood graph',
    });

    this.viewport = createSvgEl('g', { class: 'graph-viewport' });
    this.posHullLayer = createSvgEl('g', { class: 'layer-pos-hulls' });
    this.catHullLayer = createSvgEl('g', { class: 'layer-cat-hulls' });
    this.sharedEdgeLayer = createSvgEl('g', { class: 'layer-shared-edges' });
    this.edgeLayer = createSvgEl('g', { class: 'layer-edges' });
    this.nodeLayer = createSvgEl('g', { class: 'layer-nodes' });
    this.labelLayer = createSvgEl('g', { class: 'layer-labels' });

    this.viewport.append(
      this.posHullLayer,
      this.catHullLayer,
      this.sharedEdgeLayer,
      this.edgeLayer,
      this.nodeLayer,
      this.labelLayer,
    );
    this.svg.append(this.viewport);
    this.container.append(this.svg);

    this.computeInitialLayout();
    this.render();
    this.attachEvents();
    this.fitToView(false);
  }

  private computeInitialLayout(): void {
    const posNodes = this.model.nodes.filter((n) => n.kind === 'position');
    const posCount = posNodes.length;
    const outerRadius = 560;

    // Place Position neighborhoods evenly on a large ring
    posNodes.forEach((posNode, idx) => {
      const baseAngle = -Math.PI / 2 + (idx * Math.PI * 2) / posCount;
      // Slightly larger ring offset for dense positions
      const densityBoost = Math.max(0, (posNode.count - 12) * 10);
      const r = outerRadius + densityBoost;
      posNode.x = Math.cos(baseAngle) * r;
      posNode.y = Math.sin(baseAngle) * r;

      const cats = this.model.nodes.filter(
        (n) => n.kind === 'category' && n.positionSlug === posNode.positionSlug,
      );

      if (cats.length === 1) {
        const cat = cats[0];
        cat.x = posNode.x + Math.cos(baseAngle) * 110;
        cat.y = posNode.y + Math.sin(baseAngle) * 110;
        this.layoutCategoryChildren(cat, posNode, baseAngle, 1.35);
      } else {
        const spread = Math.min(Math.PI * 1.45, cats.length * 0.92);
        cats.forEach((cat, cIdx) => {
          const offset =
            cats.length > 1
              ? -spread / 2 + (spread * cIdx) / (cats.length - 1)
              : 0;
          const catAngle = baseAngle + offset;
          const catDist = 148 + Math.min(36, cat.count * 4);
          cat.x = posNode.x + Math.cos(catAngle) * catDist;
          cat.y = posNode.y + Math.sin(catAngle) * catDist;
          this.layoutCategoryChildren(cat, posNode, catAngle, 1.05);
        });
      }
    });

    // Run lightweight collision separation among technique nodes inside each position
    // and among category hulls so nothing overlaps.
    for (let iter = 0; iter < 55; iter += 1) {
      const techs = this.model.nodes.filter((n) => n.kind === 'technique');
      for (let i = 0; i < techs.length; i += 1) {
        for (let j = i + 1; j < techs.length; j += 1) {
          const a = techs[i];
          const b = techs[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.categoryKey === b.categoryKey && a.positionSlug === b.positionSlug ? 58 : 74;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.42;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }

      // Gently pull each technique back toward its category node
      for (const edge of this.model.edges) {
        if (edge.kind !== 'contains') continue;
        const src = this.model.nodeById.get(edge.source);
        const tgt = this.model.nodeById.get(edge.target);
        if (!src || !tgt) continue;
        if (tgt.kind === 'technique') {
          const dx = tgt.x - src.x;
          const dy = tgt.y - src.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const targetDist = 86;
          if (dist > targetDist) {
            const pull = (dist - targetDist) * 0.08;
            tgt.x -= (dx / dist) * pull;
            tgt.y -= (dy / dist) * pull;
          }
        }
      }
    }

    // Separate whole position neighborhoods if any outer hulls touch
    for (let iter = 0; iter < 18; iter += 1) {
      const hulls = this.computePositionHulls();
      for (let i = 0; i < hulls.length; i += 1) {
        for (let j = i + 1; j < hulls.length; j += 1) {
          const a = hulls[i];
          const b = hulls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = a.r + b.r + 58;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            this.shiftPosition(a.positionSlug, -nx * push, -ny * push);
            this.shiftPosition(b.positionSlug, nx * push, ny * push);
          }
        }
      }
    }
  }

  private layoutCategoryChildren(
    cat: GraphNode,
    posNode: GraphNode,
    outwardAngle: number,
    arcFactor: number,
  ): void {
    const items = this.model.nodes.filter(
      (n) =>
        n.kind === 'technique' &&
        n.positionSlug === posNode.positionSlug &&
        n.categoryKey === cat.categoryKey,
    );
    const count = items.length;
    if (count === 0) return;

    const ringRadius = count <= 3 ? 72 : count <= 6 ? 90 : 114;
    const arcSpan = Math.min(Math.PI * 1.55, Math.max(0.8, count * 0.42) * arcFactor);

    items.forEach((item, idx) => {
      if (count >= 7 && idx % 2 === 1) {
        const t = count > 1 ? idx / (count - 1) : 0.5;
        const a = outwardAngle - arcSpan / 2 + arcSpan * t;
        item.x = cat.x + Math.cos(a) * (ringRadius + 30);
        item.y = cat.y + Math.sin(a) * (ringRadius + 30);
      } else {
        const t = count > 1 ? idx / (count - 1) : 0.5;
        const a = outwardAngle - arcSpan / 2 + arcSpan * t;
        item.x = cat.x + Math.cos(a) * ringRadius;
        item.y = cat.y + Math.sin(a) * ringRadius;
      }
    });
  }

  private shiftPosition(slug: string, dx: number, dy: number): void {
    for (const node of this.model.nodes) {
      if (node.positionSlug === slug) {
        node.x += dx;
        node.y += dy;
      }
    }
  }

  private computeHull(nodes: GraphNode[], padding: number): { x: number; y: number; r: number } {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      minX = Math.min(minX, n.x - n.radius);
      maxX = Math.max(maxX, n.x + n.radius);
      minY = Math.min(minY, n.y - n.radius);
      maxY = Math.max(maxY, n.y + n.radius);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    let maxDist = 0;
    for (const n of nodes) {
      const d = Math.hypot(n.x - cx, n.y - cy) + n.radius;
      if (d > maxDist) maxDist = d;
    }
    return { x: cx, y: cy, r: maxDist + padding };
  }

  private computePositionHulls(): HullInfo[] {
    return this.model.positions.map((pos) => {
      const members = this.model.nodes.filter((n) => n.positionSlug === pos.slug);
      const hull = this.computeHull(members, 46);
      return {
        ...hull,
        colorIndex: pos.colorIndex,
        label: pos.name,
        positionSlug: pos.slug,
      };
    });
  }

  private computeCategoryHulls(): HullInfo[] {
    const catNodes = this.model.nodes.filter((n) => n.kind === 'category');
    return catNodes.map((cat) => {
      const members = this.model.nodes.filter(
        (n) =>
          n.positionSlug === cat.positionSlug &&
          n.categoryKey === cat.categoryKey,
      );
      const hull = this.computeHull(members, 24);
      return {
        ...hull,
        colorIndex: cat.colorIndex,
        label: cat.label,
        positionSlug: cat.positionSlug,
        categoryKey: cat.categoryKey,
      };
    });
  }

  private render(): void {
    this.posHullLayer.innerHTML = '';
    this.catHullLayer.innerHTML = '';
    this.sharedEdgeLayer.innerHTML = '';
    this.edgeLayer.innerHTML = '';
    this.nodeLayer.innerHTML = '';
    this.labelLayer.innerHTML = '';
    this.nodeEls.clear();
    this.edgeEls.clear();
    this.posHullEls.clear();
    this.catHullEls.clear();

    // 1. Position neighborhood hulls
    for (const hull of this.computePositionHulls()) {
      const g = createSvgEl('g', {
        class: `hull-pos pos-tone-${hull.colorIndex}`,
        'data-pos': hull.positionSlug,
      });
      const circle = createSvgEl('circle', {
        cx: hull.x,
        cy: hull.y,
        r: hull.r,
      });
      const label = createSvgEl('text', {
        class: 'hull-pos-label',
        x: hull.x,
        y: hull.y - hull.r + 22,
        'text-anchor': 'middle',
      });
      label.textContent = hull.label.toUpperCase();
      g.append(circle, label);
      g.addEventListener('click', (e) => {
        e.stopPropagation();
        const posNode = this.model.nodeById.get(`pos:${hull.positionSlug}`);
        if (posNode) this.selectNode(posNode.id);
      });
      this.posHullLayer.append(g);
      this.posHullEls.set(hull.positionSlug, g);
    }

    // 2. Category sub-neighborhood hulls
    for (const hull of this.computeCategoryHulls()) {
      const key = `${hull.positionSlug}:${hull.categoryKey}`;
      const g = createSvgEl('g', {
        class: `hull-cat pos-tone-${hull.colorIndex}`,
        'data-pos': hull.positionSlug,
        'data-cat': key,
      });
      const circle = createSvgEl('circle', {
        cx: hull.x,
        cy: hull.y,
        r: hull.r,
      });
      g.append(circle);
      this.catHullLayer.append(g);
      this.catHullEls.set(key, g);
    }

    // 3. Edges
    for (const edge of this.model.edges) {
      const src = this.model.nodeById.get(edge.source);
      const tgt = this.model.nodeById.get(edge.target);
      if (!src || !tgt) continue;

      if (edge.kind === 'shared') {
        const path = createSvgEl('path', {
          class: 'edge-shared',
          d: this.getCurvedPath(src, tgt),
          'data-edge-id': edge.id,
        });
        this.sharedEdgeLayer.append(path);
        this.edgeEls.set(edge.id, path);
      } else {
        const line = createSvgEl('line', {
          class: `edge-contains pos-tone-${src.colorIndex} ${
            src.kind === 'position' ? 'edge-primary' : 'edge-secondary'
          }`,
          x1: src.x,
          y1: src.y,
          x2: tgt.x,
          y2: tgt.y,
          'data-edge-id': edge.id,
        });
        this.edgeLayer.append(line);
        this.edgeEls.set(edge.id, line);
      }
    }

    // 4. Nodes
    for (const node of this.model.nodes) {
      const g = createSvgEl('g', {
        class: `graph-node node-${node.kind} pos-tone-${node.colorIndex}`,
        transform: `translate(${node.x}, ${node.y})`,
        'data-node-id': node.id,
        tabindex: 0,
        role: 'button',
        'aria-label': node.qualifier
          ? `${node.label} (${node.qualifier}) in ${node.positionName}`
          : `${node.label} in ${node.positionName}`,
      });

      const halo = createSvgEl('circle', {
        class: 'node-halo',
        r: node.radius + (node.kind === 'technique' ? 6 : 8),
      });
      const circle = createSvgEl('circle', {
        class: 'node-circle',
        r: node.radius,
      });
      g.append(halo, circle);

      if (node.kind === 'position') {
        const countText = createSvgEl('text', {
          class: 'node-count',
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
        });
        countText.textContent = String(node.count);
        g.append(countText);
      } else if (node.kind === 'category') {
        const countText = createSvgEl('text', {
          class: 'node-count-sm',
          'text-anchor': 'middle',
          'dominant-baseline': 'central',
        });
        countText.textContent = String(node.count);
        g.append(countText);
      }

      const labelText = node.qualifier ? `${node.label} · ${node.qualifier}` : node.label;
      const label = createSvgEl('text', {
        class: `node-label label-${node.kind}`,
        y: node.radius + (node.kind === 'position' ? 16 : node.kind === 'category' ? 14 : 13),
        'text-anchor': 'middle',
      });
      label.textContent = labelText;
      g.append(label);

      g.addEventListener('pointerenter', () => {
        this.hoveredId = node.id;
        this.updateVisualState();
      });
      g.addEventListener('pointerleave', () => {
        if (this.hoveredId === node.id) {
          this.hoveredId = null;
          this.updateVisualState();
        }
      });
      g.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        this.pointerMoved = false;
        this.suppressNextSvgClick = false;
        this.draggingNode = node;
        const world = this.screenToWorld(e.clientX, e.clientY);
        this.dragStartWorldX = world.x;
        this.dragStartWorldY = world.y;
        this.dragStartClientX = e.clientX;
        this.dragStartClientY = e.clientY;
        this.dragNodeOriginX = node.x;
        this.dragNodeOriginY = node.y;
        this.svg.setPointerCapture(e.pointerId);
      });
      g.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.selectNode(node.id);
        }
      });

      this.nodeLayer.append(g);
      this.nodeEls.set(node.id, g);
    }

    this.updateVisualState();
  }

  private getCurvedPath(src: GraphNode, tgt: GraphNode): string {
    const mx = (src.x + tgt.x) / 2;
    const my = (src.y + tgt.y) / 2;
    // Gently pull curves toward graph center for cleaner bundling
    const cx = mx * 0.72;
    const cy = my * 0.72;
    return `M ${src.x} ${src.y} Q ${cx} ${cy} ${tgt.x} ${tgt.y}`;
  }

  private refreshGeometry(): void {
    for (const hull of this.computePositionHulls()) {
      const g = this.posHullEls.get(hull.positionSlug);
      if (!g) continue;
      const circle = g.querySelector('circle');
      const label = g.querySelector('text');
      if (circle) {
        circle.setAttribute('cx', String(hull.x));
        circle.setAttribute('cy', String(hull.y));
        circle.setAttribute('r', String(hull.r));
      }
      if (label) {
        label.setAttribute('x', String(hull.x));
        label.setAttribute('y', String(hull.y - hull.r + 22));
      }
    }

    for (const hull of this.computeCategoryHulls()) {
      const key = `${hull.positionSlug}:${hull.categoryKey}`;
      const g = this.catHullEls.get(key);
      if (!g) continue;
      const circle = g.querySelector('circle');
      if (circle) {
        circle.setAttribute('cx', String(hull.x));
        circle.setAttribute('cy', String(hull.y));
        circle.setAttribute('r', String(hull.r));
      }
    }

    for (const edge of this.model.edges) {
      const el = this.edgeEls.get(edge.id);
      const src = this.model.nodeById.get(edge.source);
      const tgt = this.model.nodeById.get(edge.target);
      if (!el || !src || !tgt) continue;
      if (edge.kind === 'shared') {
        el.setAttribute('d', this.getCurvedPath(src, tgt));
      } else {
        el.setAttribute('x1', String(src.x));
        el.setAttribute('y1', String(src.y));
        el.setAttribute('x2', String(tgt.x));
        el.setAttribute('y2', String(tgt.y));
      }
    }

    for (const node of this.model.nodes) {
      const el = this.nodeEls.get(node.id);
      if (el) {
        el.setAttribute('transform', `translate(${node.x}, ${node.y})`);
      }
    }
  }

  private updateVisualState(): void {
    const focusId = this.hoveredId ?? this.selectedId;
    const neighbors = focusId ? this.model.neighborsById.get(focusId) : null;
    const q = this.searchQuery.trim().toLowerCase();

    this.svg.classList.toggle('hide-labels', !this.showLabels);
    this.svg.classList.toggle('hide-shared', !this.showSharedEdges);

    // Position hulls
    this.posHullEls.forEach((el, slug) => {
      const visible = this.activePositions.has(slug);
      el.classList.toggle('is-hidden', !visible);
      const focusNode = focusId ? this.model.nodeById.get(focusId) : null;
      const dim = Boolean(focusNode && focusNode.positionSlug !== slug);
      el.classList.toggle('is-dimmed', dim);
    });

    // Category hulls
    this.catHullEls.forEach((el, key) => {
      const [slug, catKey] = key.split(':');
      const visible = this.activePositions.has(slug);
      el.classList.toggle('is-hidden', !visible);
      const focusNode = focusId ? this.model.nodeById.get(focusId) : null;
      const sameSub =
        focusNode &&
        focusNode.positionSlug === slug &&
        (focusNode.kind === 'position' || focusNode.categoryKey === catKey);
      el.classList.toggle('is-dimmed', Boolean(focusNode && !sameSub));
    });

    // Nodes
    for (const node of this.model.nodes) {
      const el = this.nodeEls.get(node.id);
      if (!el) continue;

      const visible = this.activePositions.has(node.positionSlug);
      el.classList.toggle('is-hidden', !visible);

      const isSelected = node.id === this.selectedId;
      const isHovered = node.id === this.hoveredId;
      el.classList.toggle('is-selected', isSelected);
      el.classList.toggle('is-hovered', isHovered);

      const matchesSearch = q.length === 0 || node.searchText.includes(q);
      el.classList.toggle('is-match', q.length > 0 && matchesSearch);

      let isDimmed = false;
      if (q.length > 0 && !matchesSearch) {
        isDimmed = true;
      } else if (focusId && node.id !== focusId && !neighbors?.has(node.id)) {
        // Also keep nodes in the same category softly visible when focusing a position/category
        const focusNode = this.model.nodeById.get(focusId);
        const samePosition = focusNode?.kind === 'position' && node.positionSlug === focusNode.positionSlug;
        if (!samePosition) {
          isDimmed = true;
        }
      }
      el.classList.toggle('is-dimmed', isDimmed);
    }

    // Edges
    for (const edge of this.model.edges) {
      const el = this.edgeEls.get(edge.id);
      const src = this.model.nodeById.get(edge.source);
      const tgt = this.model.nodeById.get(edge.target);
      if (!el || !src || !tgt) continue;

      const visible =
        this.activePositions.has(src.positionSlug) &&
        this.activePositions.has(tgt.positionSlug);
      el.classList.toggle('is-hidden', !visible);

      const activeEdge =
        Boolean(focusId) && (edge.source === focusId || edge.target === focusId);
      el.classList.toggle('is-highlighted', activeEdge);
      el.classList.toggle('is-dimmed', Boolean(focusId) && !activeEdge);
      if (edge.kind === 'shared') {
        el.classList.toggle('force-show', activeEdge);
      }
    }
  }

  private screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.tx) / this.scale,
      y: (clientY - rect.top - this.ty) / this.scale,
    };
  }

  private applyTransform(): void {
    this.viewport.setAttribute(
      'transform',
      `translate(${this.tx}, ${this.ty}) scale(${this.scale})`,
    );
  }

  private animateTo(targetTx: number, targetTy: number, targetScale: number): void {
    if (this.animFrame !== null) cancelAnimationFrame(this.animFrame);
    const startTx = this.tx;
    const startTy = this.ty;
    const startScale = this.scale;
    const startTime = performance.now();
    const duration = 360;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.tx = startTx + (targetTx - startTx) * eased;
      this.ty = startTy + (targetTy - startTy) * eased;
      this.scale = startScale + (targetScale - startScale) * eased;
      this.applyTransform();
      if (t < 1) {
        this.animFrame = requestAnimationFrame(step);
      } else {
        this.animFrame = null;
      }
    };
    this.animFrame = requestAnimationFrame(step);
  }

  private attachEvents(): void {
    this.svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pointerMoved = false;
      this.isPanning = true;
      this.panStartX = e.clientX;
      this.panStartY = e.clientY;
      this.panOriginTx = this.tx;
      this.panOriginTy = this.ty;
      this.svg.classList.add('is-panning');
      this.svg.setPointerCapture(e.pointerId);
    });

    this.svg.addEventListener('pointermove', (e) => {
      if (this.draggingNode) {
        const world = this.screenToWorld(e.clientX, e.clientY);
        const dx = world.x - this.dragStartWorldX;
        const dy = world.y - this.dragStartWorldY;
        if (Math.hypot(e.clientX - this.dragStartClientX, e.clientY - this.dragStartClientY) > 4) {
          this.pointerMoved = true;
        }
        if (!this.pointerMoved) return;

        if (this.draggingNode.kind === 'position') {
          const shiftX = this.dragNodeOriginX + dx - this.draggingNode.x;
          const shiftY = this.dragNodeOriginY + dy - this.draggingNode.y;
          this.shiftPosition(this.draggingNode.positionSlug, shiftX, shiftY);
        } else {
          this.draggingNode.x = this.dragNodeOriginX + dx;
          this.draggingNode.y = this.dragNodeOriginY + dy;
        }
        this.refreshGeometry();
        return;
      }

      if (this.isPanning) {
        const dx = e.clientX - this.panStartX;
        const dy = e.clientY - this.panStartY;
        if (Math.hypot(dx, dy) > 3) this.pointerMoved = true;
        this.tx = this.panOriginTx + dx;
        this.ty = this.panOriginTy + dy;
        this.applyTransform();
      }
    });

    const endPointer = (e: PointerEvent) => {
      if (this.draggingNode) {
        const clickedNode = this.draggingNode;
        this.draggingNode = null;
        if (e.type === 'pointerup' && !this.pointerMoved) {
          this.suppressNextSvgClick = true;
          this.selectNode(clickedNode.id);
        }
      }
      if (this.isPanning) {
        this.isPanning = false;
        this.svg.classList.remove('is-panning');
      }
      if (this.svg.hasPointerCapture(e.pointerId)) {
        this.svg.releasePointerCapture(e.pointerId);
      }
    };

    this.svg.addEventListener('pointerup', endPointer);
    this.svg.addEventListener('pointercancel', endPointer);

    this.svg.addEventListener('click', () => {
      if (this.suppressNextSvgClick) {
        this.suppressNextSvgClick = false;
        return;
      }
      if (!this.pointerMoved && this.selectedId) {
        this.selectNode(null);
      }
    });

    this.svg.addEventListener('dblclick', () => {
      this.fitToView(true);
    });

    this.svg.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = this.svg.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextScale = Math.min(2.6, Math.max(0.24, this.scale * factor));
        const ratio = nextScale / this.scale;
        this.tx = cx - (cx - this.tx) * ratio;
        this.ty = cy - (cy - this.ty) * ratio;
        this.scale = nextScale;
        this.applyTransform();
      },
      { passive: false },
    );

    window.addEventListener('resize', () => {
      // Keep view centered smoothly without hijacking manual zoom
      this.applyTransform();
    });
  }

  public selectNode(id: string | null): void {
    this.selectedId = id;
    const node = id ? this.model.nodeById.get(id) ?? null : null;
    this.updateVisualState();
    this.callbacks.onSelect(node);
  }

  public focusNode(id: string): void {
    const node = this.model.nodeById.get(id);
    if (!node) return;
    const rect = this.svg.getBoundingClientRect();
    const targetScale =
      node.kind === 'position' ? 0.92 : node.kind === 'category' ? 1.2 : 1.35;
    const targetTx = rect.width * 0.46 - node.x * targetScale;
    const targetTy = rect.height * 0.52 - node.y * targetScale;
    this.selectNode(node.id);
    this.animateTo(targetTx, targetTy, targetScale);
  }

  public setSearchQuery(query: string): void {
    this.searchQuery = query;
    this.updateVisualState();
  }

  public setActivePositions(slugs: Set<string>): void {
    this.activePositions = new Set(slugs);
    this.updateVisualState();
  }

  public setShowSharedEdges(show: boolean): void {
    this.showSharedEdges = show;
    this.updateVisualState();
  }

  public setShowLabels(show: boolean): void {
    this.showLabels = show;
    this.updateVisualState();
  }

  public zoomBy(factor: number): void {
    const rect = this.svg.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextScale = Math.min(2.6, Math.max(0.24, this.scale * factor));
    const ratio = nextScale / this.scale;
    const nextTx = cx - (cx - this.tx) * ratio;
    const nextTy = cy - (cy - this.ty) * ratio;
    this.animateTo(nextTx, nextTy, nextScale);
  }

  public fitToView(animate = true): void {
    const rect = this.svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const visibleNodes = this.model.nodes.filter((n) =>
      this.activePositions.has(n.positionSlug),
    );
    const list = visibleNodes.length > 0 ? visibleNodes : this.model.nodes;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of list) {
      minX = Math.min(minX, n.x - 80);
      maxX = Math.max(maxX, n.x + 80);
      minY = Math.min(minY, n.y - 80);
      maxY = Math.max(maxY, n.y + 80);
    }

    const width = maxX - minX;
    const height = maxY - minY;
    const padX = 90;
    const padTop = 140;
    const padBottom = 80;
    const scaleX = (rect.width - padX * 2) / Math.max(1, width);
    const scaleY = (rect.height - padTop - padBottom) / Math.max(1, height);
    const targetScale = Math.min(1.4, Math.max(0.26, Math.min(scaleX, scaleY)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const targetTx = rect.width / 2 - cx * targetScale;
    const targetTy = padTop + (rect.height - padTop - padBottom) / 2 - cy * targetScale;

    if (animate) {
      this.animateTo(targetTx, targetTy, targetScale);
    } else {
      this.tx = targetTx;
      this.ty = targetTy;
      this.scale = targetScale;
      this.applyTransform();
    }
  }

  public getEdgeCountByKind(kind: GraphEdge['kind']): number {
    return this.model.edges.filter((e) => e.kind === kind).length;
  }
}
