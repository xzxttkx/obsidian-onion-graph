import { describe, expect, it } from 'vitest';
import { MergeModel } from '../../src/graph/mergeModel';

const graph = {
	nodes: ['A.md', 'B.md', 'C.md', 'D.md'].map((id) => ({ id, label: id.slice(0, 1) })),
	edges: [
		{ source: 'A.md', target: 'B.md' },
		{ source: 'A.md', target: 'C.md' },
		{ source: 'B.md', target: 'D.md' },
		{ source: 'C.md', target: 'D.md' },
	],
};

describe('MergeModel', () => {
	it('merges a member and lifts its outside edges with a weight', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		expect(model.getVisibleGraph()).toEqual({
			nodes: [
				{ id: 'A.md', depth: 0, memberCount: 1, expanded: false, children: [] },
				{ id: 'C.md', depth: 0, memberCount: 0, expanded: false, children: [] },
				{ id: 'D.md', depth: 0, memberCount: 0, expanded: false, children: [] },
			],
			edges: [
				{ source: 'A.md', target: 'C.md', weight: 1 },
				{ source: 'A.md', target: 'D.md', weight: 1 },
				{ source: 'C.md', target: 'D.md', weight: 1 },
			],
		});
	});

	it('enforces one parent and expands one level', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		model.merge('B.md', ['D.md']);
		expect(model.canMerge('C.md', 'B.md').ok).toBe(false);
		model.toggle('A.md');
		expect(model.getVisibleGraph().nodes.map((node) => node.id)).toEqual(['A.md', 'B.md', 'C.md']);
		expect(model.getVisibleGraph().nodes.find((node) => node.id === 'A.md')).toMatchObject({ expanded: true, children: ['B.md'] });
	});

	it('round trips merge state', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		model.toggle('A.md');
		const restored = new MergeModel(graph, model.getState());
		expect(restored.getVisibleGraph().nodes.map((node) => node.id)).toEqual(['A.md', 'B.md', 'C.md', 'D.md']);
	});

	it('reports neighbor states and supports unmerge', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		const states = Object.fromEntries(model.getMergeOptions('A.md').map((option) => [option.id, option.state]));
		expect(states).toEqual({ 'B.md': 'member', 'C.md': 'available' });
		model.unmerge('A.md', ['B.md']);
		expect(model.getVisibleGraph().nodes.find((node) => node.id === 'A.md')?.memberCount).toBe(0);
	});

	it('removes deleted files and their stale merge state on graph refresh', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		model.setGraph({
			nodes: graph.nodes.filter((node) => node.id !== 'B.md'),
			edges: graph.edges.filter((edge) => edge.source !== 'B.md' && edge.target !== 'B.md'),
		});
		expect(model.getVisibleGraph().nodes.map((node) => node.id)).toEqual(['A.md', 'C.md', 'D.md']);
		expect(model.getState()).toEqual({ parent: {}, expanded: [] });
	});
});
