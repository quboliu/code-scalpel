# 方案设计

## 候选方案

### 方案 A：仅在 Header 临时加按钮

优点是改动最小。缺点是移动端、类型、测试和 i18n 都不完整，后续继续接 UA 原生能力时会形成临时分支。

### 方案 B：把 Knowledge 作为正式第三视图模式

扩展视图 mode 类型，Header、移动抽屉、主画布、i18n 和测试同步接入。Knowledge 数据先由当前 `CardsGraphModel` 投影生成，后续再把数据源替换为 UA graph contract / 后端真实知识图。

### 最终方案

采用方案 B。

## 设计要点

- 将源码里的视图模式类型重命名为 `CardsGraphViewMode = structural | domain | knowledge`，避免继续使用只指向 domain 的旧命名。
- `CardsGraphView` 使用 `useMemo(buildCardsKnowledgeGraph(model))` 构建知识图，避免每次 render 重建。
- 主画布分支改为三分支：
  - `domain` 渲染领域视图。
  - `knowledge` 渲染 `CardsKnowledgeGraphCanvas`。
  - 其他渲染结构视图。
- Knowledge 选择语义：
  - 点击空白：`clearSelection()`。
  - 点击节点：调用 `revealNodeWithDetail(nodeId)`，复用当前 Cards 选择、访问历史、侧栏信息。
- Header 和移动抽屉增加「知识 / Knowledge」按钮。
- `locale.common` 增加 `knowledge` 文案。

## 实施切片

1. 类型与文案切片：重命名 view mode union，补中英文文案。
2. UI 入口切片：Header 和移动抽屉新增 Knowledge 按钮。
3. 主画布切片：`CardsGraphView` 引入 `buildCardsKnowledgeGraph` 和 `CardsKnowledgeGraphCanvas`，接入选择回调。
4. 测试切片：补 Header/移动端/主视图知识模式渲染测试，并回归已有知识图原型测试。
5. 验证与部署切片：运行目标测试、`tsc`、lint，部署 3000 并做真实页面 console 冒烟。

## 接口与数据结构

- 新增 `CardsGraphViewMode`，包含 `'structural' | 'domain' | 'knowledge'`。
- `CardsHeader` / `CardsMobileControls` 的 `onGraphViewModeChange` 支持 `'knowledge'`。
- 新增或更新测试选择器：
  - `ua-cards-mode-knowledge`
  - `ua-cards-mobile-mode-knowledge`

## 兼容性

- 默认 mode 仍为 `structural`，不改变现有入口默认行为。
- 结构视图和领域视图原有 test id 保持不变。
- Knowledge 仅使用前端投影数据，不要求后端立即升级。

## 回滚方案

如知识模式造成线上异常，可回滚本任务 commit；默认结构视图不涉及数据迁移或后端变更。

## 验证方案

- 运行新增/相关 vitest。
- 运行 `npx tsc --noEmit`。
- 运行 `npm run lint`。
- 部署到 3000。
- 使用真实浏览器检查 Cards 页面并点击 Knowledge 按钮，确认无 console error 且 `cards-knowledge-canvas` 出现。
