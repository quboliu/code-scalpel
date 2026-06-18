# 02 现状分析

## 文档信息

- Task ID: 202606172345-ua-cards-shell-state
- 需求标题: Cards 视图 UA Shell 与画布外壳继续拆分
- 日期: 2026-06-17
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 本次是否改动 |
| --- | --- | --- |
| `CardsGraphView.tsx` | Cards 顶层编排、状态、Header、画布、Onboarding | 是 |
| `CardsSearchBar.tsx` | 搜索 UI | 否，调用保持 |
| `CardsFilterPanel.tsx` | 筛选面板 | 否，作为 Header 子模块使用 |
| `CardsInfoPanels.tsx` | 侧栏信息面板 | 否，调用保持 |
| `CardsPathFinderModal.tsx` | 路径弹窗 | 否，调用保持 |
| `CardsCodeViewer.tsx` | 源码查看器 | 否，调用保持 |
| `cardsVisibleGraph.ts` | 可见图派生与边/路径逻辑 | 否 |

## 2. 当前调用链

```text
CardsGraphPage
  -> buildUaCardsModel
  -> CardsGraphView
      -> CardsGraphViewInner
          -> 状态 useState
          -> 可见图派生
          -> Header 内联
          -> CardsSearchBar
          -> ReactFlow 内联
          -> Breadcrumb 内联
          -> Sidebar
          -> Modal / Onboarding 内联
```

## 3. 当前问题

- `CardsGraphView.tsx` 虽已降到 714 行，但仍承担 UI shell 和 React Flow canvas 的实现。
- Header 内联包含品牌、视图切换、导航、筛选 quick toggles、导出、路径、语言、主题、帮助，后续继续接 Theme/Keyboard/Diff 会继续膨胀。
- Breadcrumb 与 graph hint 写在画布区域内部，后续需要抽象为 shell slot。
- Onboarding 仍在主文件中，和 UA `OnboardingOverlay.tsx` 不一致。

## 4. 上下游影响

- 上游数据 model 不变。
- 下游 UI 行为应保持不变。
- 该切片只影响 Cards 视图，默认 MapLibre 地图不受影响。

## 5. 已有保护

- 前端构建可捕获 TS/Next 类型问题。
- `ua-cards-model` 与 `geojson-api` 测试覆盖 Cards model 与 GeoJSON 关键路径。
- `frontend-verify` 可做真实部署浏览器冒烟。
