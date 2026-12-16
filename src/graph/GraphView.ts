import { ItemView, Setting, setIcon, type WorkspaceLeaf } from 'obsidian';
import type { GraphData } from './model';
import { renderGraph, type GraphRenderApi } from './renderGraph';
import type { GraphSettings } from './settings';

export const GRAPH_VIEW_TYPE = 'concentric-graph';

function formatValue(value: number): string {
	return String(Math.round(value * 100) / 100);
}

export class GraphView extends ItemView {
	private renderApi: GraphRenderApi | undefined;
	private canvasEl: HTMLElement | undefined;
	private panelEl: HTMLElement | undefined;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly loadGraph: () => Promise<GraphData>,
		private readonly openNote: (path: string) => void,
		private readonly longPress: ((path: string) => void) | undefined,
		private readonly getSettings: () => GraphSettings,
		private readonly onSettingsChange: (settings: GraphSettings) => void,
	) {
		super(leaf);
	}

	getViewType(): string { return GRAPH_VIEW_TYPE; }
	getDisplayText(): string { return 'Onion Graph'; }
	getIcon(): string { return 'waypoints'; }

	async onOpen(): Promise<void> {
		this.contentEl.addClass('concentric-graph-view');
		this.canvasEl = this.contentEl.createDiv({ cls: 'concentric-graph-canvas' });

		const gear = this.contentEl.createDiv({ cls: 'concentric-graph-settings-button' });
		setIcon(gear, 'gear');
		gear.addEventListener('click', () => {
			this.panelEl?.classList.toggle('is-open');
		});

		this.buildPanel();
		await this.refresh();
	}

	private buildPanel(): void {
		this.panelEl = this.contentEl.createDiv({ cls: 'concentric-graph-settings' });
		this.addSection('Appearance', (section) => {
			const s = this.getSettings();
			new Setting(section).setName('Arrows').addToggle((toggle) => {
				toggle.setValue(s.showArrows).onChange((value) => this.commit({ ...s, showArrows: value }));
			});
			this.addSlider(section, 'Label opacity', s.textOpacity, 0, 1, 0.01, (value) => {
				this.commit({ ...this.getSettings(), textOpacity: value });
			});
			this.addSlider(section, 'Node size', s.nodeScale, 0.3, 2, 0.05, (value) => {
				this.commit({ ...this.getSettings(), nodeScale: value });
			});
			this.addSlider(section, 'Line width', s.lineScale, 0.3, 3, 0.05, (value) => {
				this.commit({ ...this.getSettings(), lineScale: value });
			});
			new Setting(section).addButton((button) => {
				button.setButtonText('Replay layout').onClick(() => this.renderApi?.play());
			});
		});
		this.addSection('Forces', (section) => {
			const s = this.getSettings();
			this.addSlider(section, 'Center force', s.centerStrength, 0, 1, 0.01, (value) => {
				this.commit({ ...this.getSettings(), centerStrength: value });
			});
			this.addSlider(section, 'Repel force', s.repelStrength, 0, 300, 1, (value) => {
				this.commit({ ...this.getSettings(), repelStrength: value });
			});
			this.addSlider(section, 'Link force', s.linkStrength, 0.05, 1, 0.01, (value) => {
				this.commit({ ...this.getSettings(), linkStrength: value });
			});
			this.addSlider(section, 'Link distance', s.linkDistance, 20, 150, 1, (value) => {
				this.commit({ ...this.getSettings(), linkDistance: value });
			});
		});
	}

	private addSection(title: string, fill: (section: HTMLElement) => void): void {
		const header = this.panelEl!.createDiv({ cls: 'concentric-graph-settings-heading', text: title });
		const body = this.panelEl!.createDiv({ cls: 'concentric-graph-settings-section' });
		header.addEventListener('click', () => body.classList.toggle('is-collapsed'));
		fill(body);
	}

	private addSlider(
		parent: HTMLElement,
		name: string,
		value: number,
		min: number,
		max: number,
		step: number,
		onChange: (value: number) => void,
	): void {
		const setting = new Setting(parent).setName(name);
		const valueEl = setting.nameEl.createSpan({
			cls: 'concentric-graph-setting-value',
			text: formatValue(value),
		});
		setting.addSlider((slider) => {
			slider.setLimits(min, max, step).setValue(value).onChange((next) => {
				valueEl.setText(formatValue(next));
				onChange(next);
			});
		});
	}

	private commit(next: GraphSettings): void {
		this.renderApi?.update(next);
		this.onSettingsChange(next);
	}

	async refresh(): Promise<void> {
		const positions = this.renderApi?.getPositions();
		this.renderApi?.destroy();
		this.renderApi = renderGraph(
			this.canvasEl!,
			await this.loadGraph(),
			this.getSettings(),
			this.openNote,
			this.longPress,
			positions,
		);
	}

	onClose(): Promise<void> {
		this.renderApi?.destroy();
		this.renderApi = undefined;
		this.contentEl.replaceChildren();
		return Promise.resolve();
	}
}
