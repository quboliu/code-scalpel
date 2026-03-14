# 现状分析

## 当前交互行为

### `handleNodeClick`（第 563-575 行）
```
左键单击节点 → 如果已展开则折叠，否则展开邻居 → 高亮节点 → 显示详情面板
```
问题：选中和展开/折叠耦合在一起，无法单纯查看节点信息。

### `handleNodeDblClick`（第 577-585 行）
```
双击节点 → 清空图 → 聚焦该节点并展开 → 显示详情
```
这个行为合理，保留。

### `handleCanvasClick`（第 587-595 行）
```
点击空白 → 清除选中高亮 → 隐藏详情面板
```
合理，保留并扩展为同时关闭右键菜单。

## 当前右侧详情面板（第 1199-1367 行）
- 显示节点基本信息（名称、包、类型、调用关系）
- 对 Function/Method 类型显示「查看 CFG」按钮
- 热力模式下显示性能数据
- 列出出边/入边并可点击跳转

面板是 `detail || activeInsight` 时显示，否则完全隐藏。

## G6 事件系统
- G6 v5 支持 `node:click`、`node:dblclick`、`node:contextmenu`、`canvas:click` 等事件
- `node:contextmenu` 事件对象包含 `client.x`、`client.y` 可用于定位菜单

## 关键发现
1. 展开/折叠操作是通过 `expandNode()` 和 `collapseNode()` 实现的，可独立调用
2. 节点高亮是通过 `highlightNode()` 实现的，与展开无关
3. 节点详情是通过 `showNodeDetail()` 实现的，与展开无关
4. 这三个操作已经是解耦的函数，只是在 `handleNodeClick` 中被混合调用
