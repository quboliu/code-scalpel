# 02 现状分析

## 文档信息

- Task ID: 202606172304-ua-cards-architecture-refactor
- 需求标题: Cards 视图全量接入 Understand Anything 的架构重整
- 日期: 2026-06-17
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `/codesets/[id]/graph` dispatcher 根据 query 切换 MapLibre 和 Cards。
- Cards 页面: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`。
- Cards 主组件: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`。
- 节点组件: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodes.tsx`。
- 数据适配: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`。
- 国际化: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`。
- 样式: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsGraphView.tsx` | 当前 Cards 工作台、状态、画布、面板、弹窗、搜索、筛选、路径、代码查看 | 是，拆分热点 |
| `CardsNodes.tsx` | React Flow nodeTypes | 可能，后续对齐 UA node 体系 |
| `cardsModel.ts` | GeoJSON 到 Cards graph model | 可能，后续抽 domain model / layout model |
| `cards.module.css` | 全部 Cards 样式 | 是，后续分层或至少建立命名边界 |
| `locales.ts` | 中英文文案 | 是，后续扩展 UA locale 结构 |
| `page.tsx` | Map/Cards dispatcher | 首片尽量不动 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户访问 /codesets/:id/graph?view=cards
  -> graph/page.tsx 选择 CardsGraphPage
  -> CardsGraphPage 调 fetchMapGeoJSON(projectId)
  -> buildUaCardsModel(geojson)
  -> CardsGraphView 渲染 React Flow、header、sidebar、modal
```

### 2.2 关键调用说明

- Cards 仍以 Map GeoJSON 为输入，不是专门的 Cards API。
- `CardsGraphView` 根据 active layer/package、filter、expanded files、selection 派生当前可见节点和边。
- Path Finder 基于当前可见图做 BFS。
- Code Viewer 复用 `api.files.content(projectId, normalizeSourcePath(file.id))`。

## 3. 当前实现机制

### 3.1 功能行为

已具备：

- Map/Cards 视图切换。
- Overview / layer / package detail 三层视图。
- file container 展开/收起。
- 搜索 package/file/symbol。
- 一跳高亮。
- Filter Panel。
- Path Finder。
- Code Viewer dock/modal。
- Project overview / project tour 轻量实现。
- 中英文切换。
- onboarding。

### 3.2 关键逻辑

- 单组件内维护大部分 UI 状态。
- 多个弹层和工具栏动作在同一文件内实现。
- 可见图通过 `useMemo` 链路派生。
- 样式集中在一个 CSS module。

### 3.3 已有保护/约束

- `ua-cards-model` 和 `geojson-api` 有前端单测。
- 3000 已通过浏览器验证：Map/Cards 切换、onboarding 遮挡、React Flow / MapLibre 挂载。
- 默认 MapLibre 地图不受 Cards 影响。

## 4. 已知问题

- `CardsGraphView.tsx` 约 2125 行，是当前最大风险点。
- `cards.module.css` 约 1938 行，主题、布局、节点、弹窗样式未按 UA 能力模块拆分。
- 当前“Learn”更接近简化 tour，不是 UA `LearnPanel` 的完整能力。
- 当前 `Theme` 只是切 class，不是 UA theme engine。
- 当前 `Diff` 是占位按钮，不是 UA diff overlay。
- 当前 `Export` 只有基础 JSON 下载，未对齐 UA ExportMenu。
- 当前没有 `KeyboardShortcutsHelp` 完整体系。
- 当前没有 mobile layout。
- 当前没有 domain/knowledge graph 视图切换的真实实现。
- 当前没有 WarningBanner/layout issue 可视化。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards UI。
- Cards model。
- Cards locale。
- 前端验证脚本。

### 5.2 相关接口

- Map GeoJSON。
- 文件内容 API。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 本切片无表结构变更。

## 6. 上下游影响

### 6.1 上游依赖

- 后端 GeoJSON 必须继续提供 package/file/symbol/relEdge 信息。
- 文件内容 API 必须可按源码相对路径读取文本。

### 6.2 下游影响

- 用户从 `/graph` 切 Cards 的入口不变。
- 真实浏览器验证需覆盖当前行为不回退。

## 7. 现状结论

- 当前方案是否满足需求: 不满足全量 UA 接入的架构要求，只满足首版功能验证。
- 主要缺口: 单体组件、缺少 parity matrix、缺少专门状态层/布局层/组件层边界。
- 后续设计重点: 先架构重整，再按 UA 能力逐项接入。
