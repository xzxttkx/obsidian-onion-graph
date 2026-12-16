import { describe, expect, it } from 'vitest';
import type { TFile } from 'obsidian';
import { buildGraph } from '../../src/graph/model';

function file(path: string): TFile {
	const name = path.split(/[\\/]/).pop() ?? path;
	return { path, name, basename: name.replace(/\.md$/, '') ?? path } as TFile;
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

	it('normalizes backslash and ./ prefix paths before matching links', () => {
		const graph = buildGraph(
			[file('Folder\\B.md'), file('A.md')],
			{ './A.md': { 'Folder/B.md': 1 } },
		);
		expect(graph.nodes).toEqual([
			{ id: 'Folder/B.md', label: 'B' },
			{ id: 'A.md', label: 'A' },
		]);
		expect(graph.edges).toEqual([{ source: 'A.md', target: 'Folder/B.md' }]);
	});

	it('skips links whose source is outside the markdown node set', () => {
		const graph = buildGraph([file('A.md'), file('B.md')], {
			'ghost.md': { 'A.md': 1 },
		});
		expect(graph.edges).toEqual([]);
	});

	it('sorts edges by source then target', () => {
		const graph = buildGraph(
			[file('B.md'), file('A.md'), file('C.md')],
			{
				'B.md': { 'C.md': 1 },
				'A.md': { 'B.md': 1, 'C.md': 1 },
			},
		);
		expect(graph.edges.map((edge) => `${edge.source}|${edge.target}`)).toEqual([
			'A.md|B.md',
			'A.md|C.md',
			'B.md|C.md',
		]);
	});
});
