# 05 交付：V2 Search 跳转

- Task ID: 202605160141-graph-v2-search-jump
- 日期: 2026-05-16
- 阶段: B1

## 改了什么

按"V2 化重做 G6 的实用功能"路线第一步：在 V2 实现节点搜索 + 跳转。
**仅改 `_v2/`，`_legacy/` 一行不动**（物理隔离的约束）。

新增 `_v2/components/SearchBox.tsx`：
- fuzzy match allNodes（按 displayLabel / qualified_name / package 三档评分）
- 顶部 input + 下拉 max 10 结果；带 type 色点 + type 标签
- 键盘导航（↑↓ 选择 / Enter 选中 / Esc 关闭）
- React 友好的 controlled input（避免 hidden setter 问题）

V2GraphPage 新增 handleSearchSelect：
1. detectNodeLayer(node) → setActiveLayerId（LayerTabs 自动切档）
2. 在该 Layer 内 deriveContainers → 仅展开节点所在 container
3. showNodeDetail(node) → Sidebar.NodeInfo 显示
4. setSidebarTab('info')

V2 header 内置 SearchBox + 快捷键 `/` 聚焦搜索框。

## 闭环验证

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 搜索框输入显示下拉 | ✅ | screenshots/search-dropdown.png 显示 "Doubl" 匹配 Double METHOD + DoubleValue FUNCTION |
| 选中后自动切 Layer | ✅ | diag: activeLayer="API Layer 29" |
| 自动展开节点所在 container | ✅ | diag: expandedContainers=["github container, 3 item(s), expanded"] |
| Sidebar NodeInfo 显示 | ✅ | screenshots/search-jump-result.png 右侧完整呈现 |
| 节点画布上高亮 | ✅ | DoubleValue 金棕选中 + 同 container 其他节点 dim |
| 快捷键 `/` 聚焦搜索 | ✅ | Keyboard Help 列表新增此项 |
| Legacy 完全未动 | ✅ | grep `_legacy/` 零改动 |

## 回滚

`git revert` 本 commit 即可。SearchBox 文件独立、新增 handler 独立，
不影响 V2 其他功能。
