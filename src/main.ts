import { Modal, Plugin, TFile, type App } from 'obsidian';
import { buildGraph } from './graph/model';
import { MergeModel } from './graph/mergeModel';
import type { MergeStateData } from './graph/mergeModel';
import { GraphView, GRAPH_VIEW_TYPE } from './graph/GraphView';
import { DEFAULT_SETTINGS, type GraphSettings } from './graph/settings';

export default class ConcentricGraphPlugin extends Plugin {
	private mergeModel!: MergeModel;
	private labels = new Map<string, string>();
	private settings: GraphSettings = { ...DEFAULT_SETTINGS };
	async onload(): Promise<void> {
		const saved = await this.loadData() as (Partial<MergeStateData> & { settings?: Partial<GraphSettings> }) | null;
		this.settings = { ...DEFAULT_SETTINGS, ...saved?.settings };
		this.registerView(GRAPH_VIEW_TYPE, (leaf) => new GraphView(
			leaf,
			() => this.loadGraph(),
			(path) => {
				if (this.mergeModel?.getMembers(path).length) {
					this.mergeModel.toggle(path);
					void this.persist();
					void this.refreshGraphViews();
				} else void this.app.workspace.openLinkText(path, '', false);
			},
			(path) => this.openMergeModal(path),
			() => this.settings,
			(next) => { this.settings = next; void this.persist(); },
		));
		this.addRibbonIcon('waypoints', 'Open onion graph', () => { void this.openGraphView(); });
		this.addCommand({
			id: 'open-graph',
			name: 'Open graph view',
			callback: () => { void this.openGraphView(); },
		});
		this.registerEvent(this.app.metadataCache.on('resolved', () => this.scheduleRefresh()));
		this.registerEvent(this.app.vault.on('create', (file) => { if (file instanceof TFile && file.extension === 'md') this.scheduleRefresh(); }));
		this.registerEvent(this.app.vault.on('modify', (file) => { if (file instanceof TFile && file.extension === 'md') this.scheduleRefresh(); }));
		this.registerEvent(this.app.vault.on('delete', (file) => { if (file instanceof TFile && file.extension === 'md') this.scheduleRefresh(); }));
		this.registerEvent(this.app.vault.on('rename', (file) => { if (file instanceof TFile && file.extension === 'md') this.scheduleRefresh(); }));
	}

	onunload(): void {
		if (this.refreshTimer !== undefined) window.clearTimeout(this.refreshTimer);
	}

	private refreshTimer: number | undefined;
	private scheduleRefresh(): void {
		if (this.refreshTimer !== undefined) window.clearTimeout(this.refreshTimer);
		this.refreshTimer = window.setTimeout(() => {
			this.refreshTimer = undefined;
			void this.refreshGraphViews();
		}, 300);
	}

	private async loadGraph() {
		const raw = buildGraph(this.app.vault.getMarkdownFiles(), this.app.metadataCache.resolvedLinks);
		this.labels = new Map(raw.nodes.map((node) => [node.id, node.label]));
		if (!this.mergeModel) this.mergeModel = new MergeModel(raw, await this.loadData() as Partial<MergeStateData>);
		else this.mergeModel.setGraph(raw);
		const visible = this.mergeModel.getVisibleGraph();
		return {
			nodes: visible.nodes.map((node) => ({
				id: node.id,
				label: this.labels.get(node.id) ?? node.id,
				memberCount: node.memberCount,
				depth: node.depth,
				expanded: node.expanded,
				children: node.children,
			})),
			edges: visible.edges,
		};
	}

	private persist(): Promise<void> {
		return this.saveData({ ...this.mergeModel.getState(), settings: this.settings });
	}

	private async refreshGraphViews(): Promise<void> {
		for (const leaf of this.app.workspace.getLeavesOfType(GRAPH_VIEW_TYPE)) {
			if (leaf.view instanceof GraphView) await leaf.view.refresh();
		}
	}

	private async openGraphView(): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(GRAPH_VIEW_TYPE)[0];
		const leaf = existing ?? this.app.workspace.getLeaf('tab');
		await leaf.setViewState({ type: GRAPH_VIEW_TYPE, active: true });
		void this.app.workspace.revealLeaf(leaf);
	}

	private openMergeModal(container: string): void {
		if (!this.mergeModel) return;
		new MergeModal(
			this.app,
			this.labels.get(container) ?? container,
			this.mergeModel.getMergeOptions(container),
			(mergeIds, unmergeIds) => {
				this.mergeModel.merge(container, mergeIds);
				this.mergeModel.unmerge(container, unmergeIds);
				void this.persist();
				void this.refreshGraphViews();
			},
		).open();
	}
}

interface MergeOption {
	id: string;
	state: 'member' | 'available' | 'disabled';
}

class MergeModal extends Modal {
	constructor(
		app: App,
		private readonly label: string,
		private readonly options: MergeOption[],
		private readonly onConfirm: (mergeIds: string[], unmergeIds: string[]) => void,
	) { super(app); }
	onOpen(): void {
		this.titleEl.setText(`Merge into "${this.label}"`);
		this.contentEl.createEl('p', { text: 'Tick neighboring notes to fold them in; untick a member to take it back out.' });
		const checked = new Set(this.options.filter((option) => option.state === 'member').map((option) => option.id));
		const unmergeIds: string[] = [];
		for (const option of this.options) {
			const row = this.contentEl.createDiv({ cls: 'concentric-graph-merge-option' });
			const checkbox = row.createEl('input', { type: 'checkbox' });
			checkbox.checked = option.state === 'member';
			if (option.state === 'disabled') {
				checkbox.disabled = true;
				row.createSpan({ text: `${option.id} (already in another container)` });
				continue;
			}
			row.createSpan({ text: option.id });
			checkbox.addEventListener('change', () => {
				if (checkbox.checked) {
					checked.add(option.id);
					unmergeIds.remove(option.id);
				} else {
					checked.delete(option.id);
					if (option.state === 'member') unmergeIds.push(option.id);
				}
			});
		}
		const button = this.contentEl.createEl('button', { text: 'Save' });
		button.addEventListener('click', () => {
			const mergeIds = [...checked].filter((id) => this.options.find((option) => option.id === id)?.state === 'available');
			this.onConfirm(mergeIds, unmergeIds);
			this.close();
		});
	}
	onClose(): void { this.contentEl.replaceChildren(); }
}
