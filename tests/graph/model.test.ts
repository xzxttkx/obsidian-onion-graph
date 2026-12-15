import { describe, expect, it } from 'vitest';
import type { TFile } from 'obsidian';
import { buildGraph } from '../../src/graph/model';

function file(path: string): TFile {
	return { path, name: path.split('/').pop() ?? path, basename: path.split('/').pop()?.replace(/\.md$/, '') ?? path } as TFile;
}

describe('buildGraph', () => {
	it('creates nodes and one undirected edge for a one-way link', () => {
		const graph = buildGraph([file('A.md'), file('Folder/B.md')], {
			'A.md': { 'Folder/B.md': 1 },
		});
		expect(graph.nodes).toEqual([
			{ id: 'A.md', label: 'A' },
			{ id: 'Folder/B.md', label: 'B' },
		]);
		expect(graph.edges).toEqual([{ source: 'A.md', target: 'Folder/B.md' }]);
	});

	it('deduplicates reciprocal and repeated resolved links', () => {
		const graph = buildGraph([file('A.md'), file('B.md')], {
			'A.md': { 'B.md': 4 },
			'B.md': { 'A.md': 2 },
		});
		expect(graph.edges).toEqual([{ source: 'A.md', target: 'B.md' }]);
	});

	it('ignores self-links and links to files outside the markdown node set', () => {
		const graph = buildGraph([file('A.md')], {
			'A.md': { 'A.md': 1, 'missing.md': 1 },
		});
		expect(graph.edges).toEqual([]);
	});

	it('returns an empty graph for empty input', () => {
		expect(buildGraph([], {})).toEqual({ nodes: [], edges: [] });
	});
});
