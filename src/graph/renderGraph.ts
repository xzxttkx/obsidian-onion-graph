import {
	forceCenter,
	forceLink,
	forceManyBody,
	forceSimulation,
	forceX,
	forceY,
	drag,
	select,
	zoom,
	zoomIdentity,
	type Simulation,
	type SimulationNodeDatum,
	type SimulationLinkDatum,
	type D3ZoomEvent,
	type D3DragEvent,
} from 'd3';
import type { GraphData, GraphEdge, GraphNode } from './model';
import { DEFAULT_SETTINGS, type GraphSettings } from './settings';

interface RenderNode extends GraphNode, SimulationNodeDatum {}

interface RenderLink extends SimulationLinkDatum<RenderNode> {
	source: string | RenderNode;
	target: string | RenderNode;
	weight?: number;
}

export interface GraphRenderApi {
	destroy: () => void;
	update: (settings: GraphSettings) => void;
	play: () => void;
	getPositions: () => Map<string, { x: number; y: number }>;
}

const FIXED_RING_OUTER = 10;
const BASE_HIT_R = 8;
const BASE_CORE_R = 4;

function nodeId(value: string | RenderNode): string {
	return typeof value === 'string' ? value : value.id;
}

export function renderGraph(
	container: HTMLElement,
	graph: GraphData,
	initialSettings: GraphSettings,
	onOpenNote: (path: string) => void,
	onLongPress?: (path: string) => void,
	initialPositions?: Map<string, { x: number; y: number }>,
): GraphRenderApi {
	let settings = { ...DEFAULT_SETTINGS, ...initialSettings };
	container.replaceChildren();
	const width = Math.max(container.clientWidth, 640);
	const height = Math.max(container.clientHeight, 480);
	const svg = select(container).append('svg')
		.attr('class', 'concentric-graph-svg')
		.attr('role', 'img')
		.attr('aria-label', '笔记链接图谱')
		.attr('viewBox', `0 0 ${width} ${height}`);

	const arrowId = `concentric-graph-arrow-${Math.random().toString(36).slice(2, 8)}`;
	const defs = svg.append('defs');
	defs.append('marker')
		.attr('id', arrowId)
		.attr('viewBox', '0 -5 10 10')
		.attr('refX', 9)
		.attr('refY', 0)
		.attr('markerWidth', 6)
		.attr('markerHeight', 6)
		.attr('orient', 'auto')
		.append('path')
		.attr('d', 'M0,-5L10,0L0,5')
		.attr('class', 'concentric-graph-arrow-path');

	const viewport = svg.append('g').attr('class', 'concentric-graph-viewport');
	const zoomBehavior = zoom<SVGSVGElement, unknown>().on(
		'zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
			viewport.attr('transform', event.transform.toString());
		},
	);
	svg.call(zoomBehavior).call((selection) => {
		selection.call((zoomSelection) => {
			zoomBehavior.transform(zoomSelection, zoomIdentity.translate(width / 2, height / 2));
		});
	});

	if (graph.nodes.length === 0) {
		viewport.append('text')
			.attr('class', 'concentric-graph-empty')
			.attr('text-anchor', 'middle')
			.attr('x', 0)
			.attr('y', 0)
			.text('当前笔记库没有 Markdown 笔记');
		return {
			destroy: () => {
				svg.on('.zoom', null);
				svg.remove();
			},
			update: () => undefined,
			play: () => undefined,
			getPositions: () => new Map(),
		};
	}

	const nodes: RenderNode[] = graph.nodes.map((node) => ({ ...node }));
	const links: RenderLink[] = graph.edges.map((edge: GraphEdge) => ({
		source: edge.source,
		target: edge.target,
		weight: edge.weight ?? 1,
	}));
	const adjacency = new Map<string, Set<string>>();
	for (const node of nodes) adjacency.set(node.id, new Set());
	for (const link of links) {
		const source = nodeId(link.source);
		const target = nodeId(link.target);
		adjacency.get(source)?.add(target);
		adjacency.get(target)?.add(source);
	}

	if (initialPositions && initialPositions.size > 0) {
		const childParent = new Map<string, string>();
		for (const node of nodes) {
			for (const child of node.children ?? []) childParent.set(child, node.id);
		}
		const newNodes = nodes.filter((node) => !initialPositions.has(node.id));
		newNodes.forEach((node, index) => {
			const origin = initialPositions.get(childParent.get(node.id) ?? '') ?? { x: 0, y: 0 };
			const angle = (index / newNodes.length) * Math.PI * 2;
			node.x = origin.x + Math.cos(angle) * 3;
			node.y = origin.y + Math.sin(angle) * 3;
		});
		for (const node of nodes) {
			const saved = initialPositions.get(node.id);
			if (saved) {
				node.x = saved.x;
				node.y = saved.y;
			}
		}
	}

	const edgeSelection = viewport.append('g')
		.attr('class', 'concentric-graph-edges')
		.selectAll<SVGLineElement, RenderLink>('line')
		.data(links)
		.join('line')
		.attr('class', 'concentric-graph-edge');
	const nodeSelection = viewport.append('g')
		.attr('class', 'concentric-graph-nodes')
		.selectAll<SVGGElement, RenderNode>('g')
		.data(nodes, (node) => node.id)
		.join('g')
		.attr('class', 'concentric-graph-node')
		.attr('tabindex', '0');
	nodeSelection.each(function (node) {
		const group = select(this);
		group.append('circle')
			.attr('r', BASE_HIT_R)
			.attr('class', 'concentric-graph-hit')
			.attr('data-base-r', BASE_HIT_R);
		group.append('circle')
			.attr('r', BASE_CORE_R)
			.attr('class', 'concentric-graph-core')
			.attr('data-base-r', BASE_CORE_R);
		if (node.memberCount && !node.expanded) {
			const ringCount = Math.min(6, node.memberCount + Math.max(0, node.depth ?? 0));
			for (let ring = 1; ring <= ringCount; ring++) {
				const radius = BASE_CORE_R + (ring * (FIXED_RING_OUTER - BASE_CORE_R)) / ringCount;
				group.append('circle')
					.attr('r', radius)
					.attr('class', 'concentric-graph-ring')
					.attr('data-base-r', radius);
			}
		}
		if (node.memberCount && node.expanded) {
			group.append('text')
				.attr('class', 'concentric-graph-count')
				.attr('dy', 2.2)
				.text(node.memberCount > 9 ? '∞' : String(node.memberCount));
		}
	});
	nodeSelection.append('text')
		.attr('class', 'concentric-graph-label')
		.attr('dy', 12)
		.text((node) => node.label);

	const linkForce = forceLink<RenderNode, RenderLink>(links).id((node) => node.id)
		.distance((link) => settings.linkDistance / Math.sqrt(link.weight ?? 1))
		.strength((link) => settings.linkStrength * Math.min(1, 0.4 + 0.1 * ((link.weight ?? 1) - 1)));
	const chargeForce = forceManyBody().strength(-settings.repelStrength);
	const xForce = forceX(0).strength(settings.centerStrength);
	const yForce = forceY(0).strength(settings.centerStrength);
	const simulation: Simulation<RenderNode, undefined> = forceSimulation(nodes)
		.velocityDecay(0.2)
		.force('link', linkForce)
		.force('charge', chargeForce)
		.force('x', xForce)
		.force('y', yForce)
		.force('center', forceCenter(0, 0))
		.alpha(initialPositions && initialPositions.size > 0 ? 0.12 : 1)
		.on('tick', () => {
			edgeSelection
				.attr('x1', (link) => (link.source as RenderNode).x ?? 0)
				.attr('y1', (link) => (link.source as RenderNode).y ?? 0)
				.attr('x2', (link) => (link.target as RenderNode).x ?? 0)
				.attr('y2', (link) => (link.target as RenderNode).y ?? 0);
			nodeSelection.attr('transform', (node) => `translate(${node.x ?? 0},${node.y ?? 0})`);
		});

	function applyAppearance(next: GraphSettings): void {
		edgeSelection
			.attr('stroke-width', (link) => next.lineScale * Math.min(2.5, 1 + 0.3 * ((link.weight ?? 1) - 1)))
			.attr('marker-end', next.showArrows ? `url(#${arrowId})` : null);
		nodeSelection.selectAll<SVGCircleElement, RenderNode>('circle[data-base-r]')
			.attr('r', function () { return Number(this.dataset.baseR) * next.nodeScale; });
		nodeSelection.selectAll('.concentric-graph-label').attr('opacity', next.textOpacity);
	}

	applyAppearance(settings);

	let longPressTimer: number | undefined;
	let suppressClick = false;
	let startX = 0;
	let startY = 0;
	let dragMoved = false;

	function clearLongPress(): void {
		if (longPressTimer !== undefined) {
			window.clearTimeout(longPressTimer);
			longPressTimer = undefined;
		}
	}

	nodeSelection.call(drag<SVGGElement, RenderNode>().clickDistance(6)
			.on('start', (event: D3DragEvent<SVGGElement, RenderNode, RenderNode>, node) => {
				dragMoved = false;
				startX = event.x;
				startY = event.y;
				suppressClick = false;
				if (onLongPress) {
					longPressTimer = window.setTimeout(() => {
						longPressTimer = undefined;
						suppressClick = true;
						onLongPress(node.id);
					}, 550);
				}
				if (!event.active) simulation.alpha(0.3).alphaTarget(0.3).restart();
				node.fx = node.x;
				node.fy = node.y;
			})
			.on('drag', (event: D3DragEvent<SVGGElement, RenderNode, RenderNode>, node) => {
				if (!dragMoved && Math.hypot(event.x - startX, event.y - startY) > 6) {
					dragMoved = true;
					clearLongPress();
				}
				node.fx = event.x;
				node.fy = event.y;
			})
			.on('end', (event: D3DragEvent<SVGGElement, RenderNode, RenderNode>, node) => {
				clearLongPress();
				if (!event.active) simulation.alphaTarget(0).alpha(0.05).restart();
				node.fx = null;
				node.fy = null;
			}));

	nodeSelection
		.on('pointerenter', (_event, node) => {
			nodeSelection.classed('is-focused', (candidate) => candidate.id === node.id);
			const neighbors = adjacency.get(node.id) ?? new Set<string>();
			nodeSelection.classed('is-muted', (candidate) => candidate.id !== node.id && !neighbors.has(candidate.id));
			edgeSelection.classed('is-muted', (link) => nodeId(link.source) !== node.id && nodeId(link.target) !== node.id);
		})
		.on('pointerleave', () => {
			nodeSelection.classed('is-focused', false).classed('is-muted', false);
			edgeSelection.classed('is-muted', false);
		})
		.on('click', (_event, node) => {
			if (suppressClick) {
				suppressClick = false;
				return;
			}
			onOpenNote(node.id);
		});

	return {
		update: (next: GraphSettings) => {
			const forceChanged = next.centerStrength !== settings.centerStrength
				|| next.repelStrength !== settings.repelStrength
				|| next.linkStrength !== settings.linkStrength
				|| next.linkDistance !== settings.linkDistance;
			settings = { ...next };
			applyAppearance(settings);
			if (forceChanged) {
				linkForce
					.distance((link) => settings.linkDistance / Math.sqrt(link.weight ?? 1))
					.strength((link) => settings.linkStrength * Math.min(1, 0.4 + 0.1 * ((link.weight ?? 1) - 1)));
				chargeForce.strength(-settings.repelStrength);
				xForce.strength(settings.centerStrength);
				yForce.strength(settings.centerStrength);
				simulation.alpha(0.15).restart();
			}
		},
		play: () => {
			simulation.alpha(1).alphaTarget(0).restart();
		},
		getPositions: () => new Map(nodes.map((node) => [node.id, { x: node.x ?? 0, y: node.y ?? 0 }])),
		destroy: () => {
			clearLongPress();
			simulation.stop();
			nodeSelection.on('.drag pointerenter pointerleave click', null);
			edgeSelection.on('.drag', null);
			svg.on('.zoom', null);
			svg.remove();
		},
	};
}
