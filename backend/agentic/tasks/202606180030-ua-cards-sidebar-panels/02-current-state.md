# 02 现状分析

## 文档信息

- Task ID: 202606180030-ua-cards-sidebar-panels
- 需求标题: Cards 视图侧栏面板模块化与 Info/Files tabs
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsGraphView.tsx` | 当前直接渲染 `<aside>` 和 Info/ProjectOverview | 是 |
| `CardsInfoPanels.tsx` | 混合承载 ProjectOverview、InfoPanel、FilesPanel、RelationList 和共享小组件 | 是 |
| `cards.module.css` | 已有 `.sidebarTabs`、`.tabActive` 等样式 | 可能 |
| `lib/locales.ts` | 已有 `tabs.info` / `tabs.files` | 否 |

## 2. 当前数据流 / 调用链

```text
CardsGraphView
  -> aside.sidebar
      -> selectedSelection ? InfoPanel : ProjectOverviewPanel
      -> FilesPanel 未挂入侧栏
```

## 3. 当前实现机制

- 未选中节点时展示项目概览。
- 选中节点时展示对应详情。
- `InfoPanel` 内根据 `selection.kind` 分支渲染 layer/package/file/symbol。
- `FilesPanel` 已存在，但没有被使用。
- CSS 已预留 sidebar tabs 样式。

## 4. 已知问题

- 没有 UA 的 `Info / Files` tab 交互。
- `CardsInfoPanels.tsx` 文件职责过多，不利于继续加关系路径说明。
- 右侧栏不够像 UA 的 Sidebar 结构。

## 5. 上下游影响

- 上游: Cards graph model、selection state、locale。
- 下游: 后续 Relationship Info Panel、路径解释、LLM 说明生成都会基于本侧栏模块扩展。

## 6. 现状结论

当前行为可用，但与 UA 侧栏结构仍有差距。本轮适合做低风险模块化和 tabs 功能接入。
