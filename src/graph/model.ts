import type { TFile } from 'obsidian';

export interface GraphNode {
	id: string;
	label: string;
	memberCount?: number;
	depth?: number;
	expanded?: boolean;
	children?: string[];
}

export interface GraphEdge {
	source: string;
	target: string;
	weight?: number;
}

export interface GraphData {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

function normalizePath(path: string): string {
	return path.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function buildGraph(
	files: readonly TFile[],
	resolvedLinks: Record<string, Record<string, number>>,
): GraphData {
	const nodes = files.map((file) => {
		const id = normalizePath(file.path);
		return { id, label: file.basename };
	});
	const nodeIds = new Set(nodes.map((node) => node.id));
	const edgeKeys = new Set<string>();
	const edges: GraphEdge[] = [];

	for (const [rawSource, targets] of Object.entries(resolvedLinks)) {
		const source = normalizePath(rawSource);
		if (!nodeIds.has(source)) continue;
		for (const rawTarget of Object.keys(targets)) {
			const target = normalizePath(rawTarget);
			if (!nodeIds.has(target) || source === target) continue;
			const sorted = [source, target].sort();
			const first = sorted[0]!;
			const second = sorted[1]!;
			const key = `${first}\u0000${second}`;
			if (edgeKeys.has(key)) continue;
			edgeKeys.add(key);
			edges.push({ source: first, target: second });
		}
	}

	edges.sort((a, b) => `${a.source}\u0000${a.target}`.localeCompare(`${b.source}\u0000${b.target}`));
	return { nodes, edges };
}
