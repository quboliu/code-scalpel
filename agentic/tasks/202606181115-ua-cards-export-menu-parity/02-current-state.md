# 02 现状分析

## 文档信息

- Task ID: `202606181115-ua-cards-export-menu-parity`
- 需求标题: Cards ExportMenu 对齐 UA 当前图导出语义
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `/codesets/[id]/graph?view=cards`
- 关键页面: `CardsGraphView` → `CardsHeader` → `CardsExportMenu`
- 关键工具: `cardsExportPayloads.ts`
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsExportMenu.tsx` | 导出菜单 UI 和下载触发 | 是 |
| `cardsExportPayloads.ts` | 构建 JSON/CSV/SVG payload | 是 |
| `ua-cards-export-menu.test.ts` | 导出 payload 单元测试 | 是 |
| `locales.ts` | 导出菜单文案 | 可能需要 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户点击导出按钮
  -> CardsExportMenu
  -> reactFlow.getNodes() / reactFlow.getEdges()
  -> cardsExportPayloads 构建 payload
  -> downloadText / downloadBlob 触发下载
```

### 2.2 关键调用说明

- `exportGraphJson` 直接把 ReactFlow nodes/edges 传给 `buildCardsCurrentGraphExport`。
- `exportGraphSvg` / `exportGraphPng` 直接把 ReactFlow nodes/edges 传给 `buildCardsCleanSvg`。
- `buildCardsCurrentGraphExport` 当前不检查 `hidden`。
- `buildCardsCleanSvg` 当前不检查 `hidden`，只在边端点找不到时跳过。

## 3. 当前实现机制

### 3.1 功能行为

- 导出当前图 PNG。
- 导出当前图 SVG。
- 导出当前视图 JSON。
- 导出项目概览 JSON。
- 导出全量节点 CSV。
- 导出全量边 CSV。

### 3.2 关键逻辑

- PNG 由 clean SVG 转 canvas 再编码。
- clean SVG 会画背景、曲线边、节点矩形和 label。
- CSV 是全量 model 资产清单，不是当前可见图。

### 3.3 已有保护/约束

- SVG/PNG 当前无节点时会 alert `noGraphData`。
- PNG 渲染失败会 alert `pngFailed`。
- 导出菜单支持外部 click 和 Esc 关闭。

## 4. 已知问题

- 当前图 JSON 可能导出 hidden 节点。
- 当前图 JSON 可能导出端点隐藏的边。
- clean SVG / PNG 可能把 hidden 节点画进去。
- 测试没有覆盖 hidden 语义。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- ReactFlow 当前图实例。
- Cards 可见图节点和边。
- Export payload 工具。

### 5.2 相关接口

- 无后端接口。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- CardsGraphView 传给 ReactFlow 的 nodes/edges。
- ReactFlow `hidden` 字段。

### 6.2 下游影响

- 用户下载的 PNG/SVG/JSON。
- 后续导出功能、测试和 UA 对标评估。

## 7. 现状结论

- 当前方案是否满足需求: 部分满足。
- 主要缺口: 当前图导出没有显式过滤 hidden 节点/边。
- 后续设计重点: 在 payload 层统一过滤可见图，避免每个导出按钮各自处理。
