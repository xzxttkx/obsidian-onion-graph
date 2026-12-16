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

	it('canMerge rejects self, missing, non-adjacent, already-membered, and cyclic containers', () => {
		const model = new MergeModel(graph);
		expect(model.canMerge('A.md', 'A.md')).toEqual({ ok: false, reason: 'Cannot merge a node into itself' });
		expect(model.canMerge('ghost.md', 'B.md')).toEqual({ ok: false, reason: 'Node not found' });
		expect(model.canMerge('C.md', 'B.md')).toEqual({ ok: false, reason: 'Only directly linked nodes can be merged' });
		model.merge('A.md', ['B.md']);
		expect(model.canMerge('D.md', 'B.md')).toEqual({ ok: false, reason: 'That node already belongs to another container' });
		const cyclic = new MergeModel(graph);
		cyclic.merge('B.md', ['A.md']);
		expect(cyclic.canMerge('A.md', 'B.md')).toEqual({ ok: false, reason: 'The merge would create a cycle' });
	});

	it('merge skips members that fail canMerge and keeps valid ones', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['ghost.md', 'C.md']);
		expect(model.getMembers('A.md')).toEqual(['C.md']);
	});

	it('unmerge removes members and clears container state when empty; non-member is a no-op', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		model.toggle('A.md');
		model.unmerge('A.md', ['B.md']);
		expect(model.getState()).toEqual({ parent: {}, expanded: [] });
		expect(model.getMembers('A.md')).toEqual([]);
		model.merge('A.md', ['C.md']);
		model.unmerge('A.md', ['B.md']);
		expect(model.getMembers('A.md')).toEqual(['C.md']);
	});

	it('toggle only expands containers that have members', () => {
		const model = new MergeModel(graph);
		model.toggle('C.md');
		expect(model.getState().expanded).toEqual([]);
		model.merge('A.md', ['B.md']);
		model.toggle('A.md');
		expect(model.getState().expanded).toEqual(['A.md']);
		model.toggle('A.md');
		expect(model.getState().expanded).toEqual([]);
	});

	it('marks neighbors already inside another container as disabled', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		const states = Object.fromEntries(model.getMergeOptions('D.md').map((option) => [option.id, option.state]));
		expect(states).toEqual({ 'B.md': 'disabled', 'C.md': 'available' });
	});

	it('hides members while collapsed and exposes them with depth when expanded', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		expect(model.getVisibleGraph().nodes.map((node) => node.id)).toEqual(['A.md', 'C.md', 'D.md']);
		model.toggle('A.md');
		const nodes = model.getVisibleGraph().nodes;
		expect(nodes.find((node) => node.id === 'A.md')).toMatchObject({ expanded: true, children: ['B.md'] });
		expect(nodes.find((node) => node.id === 'B.md')).toMatchObject({ depth: 1 });
	});

	it('aggregates multiple underlying links between the same visible pair', () => {
		const weighted = {
			nodes: ['A.md', 'B.md', 'C.md', 'D.md'].map((id) => ({ id, label: id.slice(0, 1) })),
			edges: [
				{ source: 'A.md', target: 'B.md' },
				{ source: 'A.md', target: 'C.md' },
				{ source: 'A.md', target: 'D.md' },
				{ source: 'B.md', target: 'D.md' },
				{ source: 'C.md', target: 'D.md' },
			],
		};
		const model = new MergeModel(weighted);
		model.merge('A.md', ['B.md']);
		const ad = model.getVisibleGraph().edges.find((edge) => edge.source === 'A.md' && edge.target === 'D.md');
		expect(ad?.weight).toBe(2);
	});

	it('drops self-loops between a node and itself', () => {
		const model = new MergeModel({
			nodes: [{ id: 'A.md', label: 'A' }],
			edges: [{ source: 'A.md', target: 'A.md' }],
		});
		expect(model.getVisibleGraph().edges).toEqual([]);
	});

	it('drops stale parent links when the container disappears on refresh', () => {
		const model = new MergeModel(graph);
		model.merge('A.md', ['B.md']);
		model.setGraph({
			nodes: graph.nodes.filter((node) => node.id !== 'A.md'),
			edges: graph.edges.filter((edge) => edge.source !== 'A.md' && edge.target !== 'A.md'),
		});
		expect(model.getState()).toEqual({ parent: {}, expanded: [] });
	});
});
