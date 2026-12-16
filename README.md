# Onion Graph

A layered graph view for [Obsidian](https://obsidian.md): fold a cluster of neighboring notes into one concentric node, then expand it back in place.

Obsidian's built-in graph view lays every note on one flat plane. Once a vault grows, dense communities blur into a single blob — you can tell there is a cluster there, but not what it is made of.

Onion Graph takes a different approach: **you manually fold neighbors into a container**. A folded container renders as a concentric-circle badge, so you can see at a glance how many members sit inside and how deep the nesting goes. Click it to expand, and the members reappear around the container instead of the whole graph re-laying itself out.

Folding is manual, not automatic clustering. You decide which cluster to tuck away.

## Features

**Fold and merge**

- Long-press a node for 550 ms to open the merge dialog, tick the neighbors to pull in, and they become one container
- Nodes that already belong to another container are greyed out, so the model never gets multiple parents
- Folded containers render as concentric circles: a core plus evenly spaced rings; ring count grows with member count and nesting depth while the outer radius stays fixed

**Expand and collapse**

- Click a container to toggle between expanded and collapsed; click a plain node to open its note
- Expanding keeps every current node position and seeds new members with a small offset around the container, so they do not pop in from nowhere
- Expanded and collapsed states persist in `data.json`

**Edges**

- Multiple underlying links between the same pair of containers merge into one line, and the merged count becomes its **weight**
- Weight drives three things at once: link length (heavier is shorter), stroke width (heavier is thicker), spring strength (heavier is tighter)

**Appearance and forces**

The gear at the top right opens a settings panel with two groups; every change applies live without reopening the view:

| Appearance | Forces |
| --- | --- |
| Arrows | Center force |
| Label opacity | Repel force |
| Node size | Link force |
| Line width | Link distance |
| Replay animation | |

Colors come from native Obsidian variables (`--graph-node`, `--graph-line`, `--graph-text`, `--graph-node-focused`), so the view follows your theme. Hovering a node highlights its neighbors and dims the rest.

## Installation

Onion Graph is not in the community directory yet. Install it with [BRAT](https://github.com/TfTHacker/obsidian42-brat): add `xzxttkx/obsidian-onion-graph` and let it pull the release assets.

Manual install: download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/xzxttkx/obsidian-onion-graph/releases) and put them in:

```
<your vault>/.obsidian/plugins/concentric-graph/
```

Restart Obsidian, enable **Onion Graph** in **Settings → Community plugins**, then click the ribbon icon or run the **Open graph view** command. The view is titled **Onion Graph**, and every label in the graph, the merge dialog, and the settings panel is in English.

> The plugin ID is `concentric-graph`; the folder name must match it or the plugin will not load.

## Usage

1. Open the graph view
2. **Long-press** a node to open the merge dialog
3. Tick the neighbors you want inside, save — they become one concentric container
4. **Click** the container to expand, click again to collapse
5. To dissolve it, long-press the container and untick its members

### Phone and tablet

The view works on mobile:

- Drag the background with one finger to pan, pinch with two fingers to zoom, drag a node to reposition it
- Tap a node to open its note; tap a container to expand or collapse it
- Long-press a node for 420 ms to open the merge dialog — shorter than on desktop to stay clear of the system long-press gesture
- The gear opens the settings panel, which becomes a full-width overlay on narrow screens

## Development

```bash
npm install
npm run dev     # watch mode
npm run build   # type check + production bundle
npm test        # unit tests (vitest)
npm run lint    # eslint + obsidianmd rules
```

```
src/
  main.ts              plugin lifecycle, view registration, merge dialog
  graph/model.ts       raw graph built from metadataCache
  graph/mergeModel.ts  merge tree, expand state, visible graph derivation
  graph/renderGraph.ts d3 force layout, long-press gesture, interaction
  graph/GraphView.ts   view container and settings panel
  graph/settings.ts    setting types and defaults
tests/                 unit tests for merge model, graph building, defaults
```

The merge data has three layers that never overwrite each other: the raw graph is read-only, the merge tree records parent-child relations (single parent only), and expand state is stored separately. The visible graph is derived from the three on every render.

## Known limitations

- Touch support landed in 0.1.1 (`touch-action`, long-press timing, full-width settings panel, view size following rotation and split view), but it is still being validated on real tablets — issues welcome
- `minAppVersion` is 1.15.1
- No time dimension: “Replay animation” re-runs the layout; it does not replay by note creation time like the core graph

## License

[0-BSD](LICENSE)

---

## 中文说明

Onion Graph（洋葱图）：把关系图谱里挤成一坨的邻居收进一个容器，按需展开。插件名、视图标题、命令名和界面文案统一用英文 `Onion Graph` / `Open graph view`，和社区目录保持一致；中文只保留在这份 README 和说明里。

- 长按节点 550ms（移动端 420ms）弹出合并管理，勾选相邻节点收进容器；已属于其他容器的节点会置灰
- 折叠后的容器是同心圆徽章：环数随成员数量和嵌套深度增加，外半径固定
- 点击容器展开 / 折叠，点击普通节点打开笔记；状态写进 `data.json`
- 容器之间的多条底层连线合并为一条，数量作为权重，同时决定长度、粗细和弹簧拉力
- 右上角齿轮调外观与力度，实时生效；配色取 Obsidian 原生变量

安装：BRAT 添加 `xzxttkx/obsidian-onion-graph`，或把 `main.js`、`manifest.json`、`styles.css` 放进 `<库>/.obsidian/plugins/concentric-graph/`。目录名必须和插件 ID 一致。

移动端：单指平移、双指缩放、轻点打开、长按弹合并窗口；设置面板为整宽浮层。
