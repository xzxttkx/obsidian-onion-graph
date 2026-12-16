import type { GraphData } from './model';

export interface VisibleNode {
	id: string;
	depth: number;
	memberCount: number;
	expanded: boolean;
	children: string[];
}

export interface VisibleEdge {
	source: string;
	target: string;
	weight: number;
}

export interface VisibleGraph {
	nodes: VisibleNode[];
	edges: VisibleEdge[];
}

export interface MergeStateData {
	parent: Record<string, string>;
	expanded: string[];
}

export class MergeModel {
	private readonly adjacency = new Map<string, Set<string>>();
	private readonly parent = new Map<string, string>();
	private readonly children = new Map<string, Set<string>>();
	private readonly expanded = new Set<string>();

	constructor(graph: GraphData, state?: Partial<MergeStateData>) {
		for (const [member, container] of Object.entries(state?.parent ?? {})) {
			this.parent.set(member, container);
		}
		for (const id of state?.expanded ?? []) this.expanded.add(id);
		this.setGraph(graph);
	}

	setGraph(graph: GraphData): void {
		this.adjacency.clear();
		for (const node of graph.nodes) this.adjacency.set(node.id, new Set());
		for (const edge of graph.edges) {
			this.adjacency.get(edge.source)?.add(edge.target);
			this.adjacency.get(edge.target)?.add(edge.source);
		}

		for (const [member, container] of this.parent) {
			if (!this.adjacency.has(member) || !this.adjacency.has(container) || member === container) this.parent.delete(member);
		}
		this.children.clear();
		for (const [member, container] of this.parent) {
			const members = this.children.get(container) ?? new Set<string>();
			members.add(member);
			this.children.set(container, members);
		}
		for (const id of this.expanded) if (!this.children.has(id)) this.expanded.delete(id);
	}

	canMerge(container: string, member: string): { ok: boolean; reason?: string } {
		if (container === member) return { ok: false, reason: 'Cannot merge a node into itself' };
		if (!this.adjacency.has(container) || !this.adjacency.has(member)) return { ok: false, reason: 'Node not found' };
		if (!this.adjacency.get(container)?.has(member)) return { ok: false, reason: 'Only directly linked nodes can be merged' };
		if (this.parent.has(member)) return { ok: false, reason: 'That node already belongs to another container' };
		let ancestor: string | undefined = container;
		while (ancestor) {
			if (ancestor === member) return { ok: false, reason: 'The merge would create a cycle' };
			ancestor = this.parent.get(ancestor);
		}
		return { ok: true };
	}

	merge(container: string, members: readonly string[]): void {
		for (const member of members) {
			if (!this.canMerge(container, member).ok) continue;
			this.attach(member, container);
		}
	}

	unmerge(container: string, members: readonly string[]): void {
		for (const member of members) {
			if (this.parent.get(member) !== container) continue;
			this.parent.delete(member);
			this.children.get(container)?.delete(member);
		}
		if (!this.children.get(container)?.size) {
			this.children.delete(container);
			this.expanded.delete(container);
		}
	}

	toggle(container: string): void {
		if (!this.children.has(container)) return;
		if (this.expanded.has(container)) this.expanded.delete(container);
		else this.expanded.add(container);
	}

	getState(): MergeStateData {
		return { parent: Object.fromEntries(this.parent), expanded: [...this.expanded] };
	}

	getMergeOptions(container: string): Array<{ id: string; state: 'member' | 'available' | 'disabled' }> {
		return [...(this.adjacency.get(container) ?? [])].sort().map((id) => {
			if (this.parent.get(id) === container) return { id, state: 'member' };
			if (this.parent.has(id)) return { id, state: 'disabled' };
			return { id, state: 'available' };
		});
	}

	getMembers(container: string): string[] {
		return [...(this.children.get(container) ?? [])].sort();
	}

	getVisibleGraph(): VisibleGraph {
		const visibleIds = new Set<string>();
		for (const id of this.adjacency.keys()) visibleIds.add(this.representative(id));
		const edgeMap = new Map<string, VisibleEdge>();
		for (const [source, targets] of this.adjacency) {
			const visibleSource = this.representative(source);
			for (const target of targets) {
				const visibleTarget = this.representative(target);
				if (visibleSource === visibleTarget) continue;
				const sorted = [visibleSource, visibleTarget].sort();
				const first = sorted[0]!;
				const second = sorted[1]!;
				const key = `${first}\u0000${second}`;
				const edge = edgeMap.get(key);
				if (edge) edge.weight++;
				else edgeMap.set(key, { source: first, target: second, weight: 1 });
			}
		}
		return {
			nodes: [...visibleIds].sort().map((id) => ({
				id,
				depth: this.depth(id),
				memberCount: this.children.get(id)?.size ?? 0,
				expanded: this.expanded.has(id),
				children: this.expanded.has(id)
					? [...(this.children.get(id) ?? [])].map((child) => this.representative(child)).filter((child) => child !== id).sort()
					: [],
			})),
			edges: [...edgeMap.values()].map((edge) => ({ ...edge, weight: edge.weight / 2 })),
		};
	}

	private representative(id: string): string {
		const chain: string[] = [];
		let current: string | undefined = id;
		while (current) {
			chain.unshift(current);
			current = this.parent.get(current);
		}
		for (const candidate of chain) if (this.children.has(candidate) && !this.expanded.has(candidate)) return candidate;
		return id;
	}

	private depth(id: string): number {
		let depth = 0;
		let current = this.parent.get(id);
		while (current) {
			depth++;
			current = this.parent.get(current);
		}
		return depth;
	}

	private attach(member: string, container: string): void {
		this.parent.set(member, container);
		const members = this.children.get(container) ?? new Set<string>();
		members.add(member);
		this.children.set(container, members);
	}
}
