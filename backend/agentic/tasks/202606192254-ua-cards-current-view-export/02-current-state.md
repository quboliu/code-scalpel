# 02 现状分析

## 文档信息

- Task ID: 202606192254-ua-cards-current-view-export
- 需求标题: UA Cards current-view source-aware 导出
- 日期: 2026-06-19
- 负责人: Worker C / Codex

## 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsExportMenu.tsx` | 导出菜单事件处理，当前使用 `useReactFlow` 读节点与边 | 是 |
| `cardsExportPayloads.ts` | JSON / CSV / Markdown / SVG payload builder | 是 |
| `ua-cards-export-menu.test.ts` | 导出 payload focused tests | 是 |

## 当前调用链

```text
用户点击导出菜单
  -> CardsExportMenu
  -> JSON: 按 graphViewMode 部分分支，否则 structural fallback
  -> SVG/PNG: buildCardsCleanSvg(reactFlow.getNodes(), reactFlow.getEdges())
  -> 浏览器下载
```

## 关键发现

- `CardsGraphView` 外层包了一层 `ReactFlowProvider`，Header 中的 `CardsExportMenu` 调用 `useReactFlow` 读取这一层 provider。
- `CardsKnowledgeGraphCanvas` 内部又创建自己的 `ReactFlowProvider`，因此 Header 菜单不能可靠读取 Knowledge 当前画布。
- Domain canvas 没有独立 provider，但 active view 无 native domain graph 时旧 JSON 会继续走 structural fallback。
- JSON payload 当前没有统一声明 `full graph` 或 `current visible graph`。

## 现状结论

当前实现不满足 source-aware current-view 导出。修正重点是把 active source 显式传入导出 helper，并让 Domain/Knowledge 的 JSON 与图像导出使用对应 graph 数据，而不是隐式读错 provider 或 fallback 到 Structural。
