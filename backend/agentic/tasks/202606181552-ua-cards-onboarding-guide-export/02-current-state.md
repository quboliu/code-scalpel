# 02 现状分析

## 文档信息

- Task ID: 202606181552-ua-cards-onboarding-guide-export
- 需求标题: Cards 视图补齐 UA onboarding guide 导出
- 日期: 2026-06-18
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- 关键页面: Cards 视图下的 `CardsGraphView` 与 `CardsHeader`
- 导出菜单: `CardsExportMenu`
- 导出 payload: `cardsExportPayloads`
- 国际化: `locales`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| CardsExportMenu | 展示并执行 PNG/SVG/JSON/CSV 导出 | 是 |
| cardsExportPayloads | 生成导出内容与下载工具 | 是 |
| locales | Cards 中英文文案 | 是 |
| ua-cards-export-menu.test.ts | 导出 payload 测试 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户点击导出菜单
  -> CardsExportMenu 对应 handler
  -> cardsExportPayloads 生成文本/blob
  -> downloadText / downloadBlob 触发浏览器下载
```

### 2.2 关键调用说明

- `CardsExportMenu` 可访问完整 `CardsGraphModel` 和当前 React Flow viewport。
- `cardsExportPayloads` 已有 JSON、CSV、SVG 等纯函数，适合扩展 Markdown 生成。
- 当前下载逻辑是浏览器侧 `a[download]`，无需后端接口。

## 3. 当前实现机制

### 3.1 功能行为

- 可导出当前画布 PNG/SVG。
- 可导出当前视图 JSON、概览 JSON、节点 CSV、边 CSV。
- 可复制单个选中节点 Explain context。

### 3.2 关键逻辑

- `buildCardsOverviewExport` 面向机器读取。
- `buildCardsNodesCsv` / `buildCardsEdgesCsv` 面向表格。
- 还没有面向人类或 LLM 的整图导读 Markdown。

### 3.3 已有保护/约束

- 导出 SVG 会过滤隐藏节点和无效边。
- CSV 会规范化路径与转义。
- UI handler 会在无图数据时 alert。

## 4. 已知问题

- UA `onboard-builder` 的确定性 Markdown 产物尚未接入。
- 当前导出菜单缺少 Markdown 类导出。
- 导览 UI 不等于可保存、可传递的导读文档。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards 模型：layers、packages、files、symbols、relations、stats。
- Cards locale：导出菜单文案与 Markdown 标题。

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖 `CardsGraphModel` 已完成构建。

### 6.2 下游影响

- 浏览器下载 Markdown。
- 后续可复用同一 Markdown 作为大模型全局 onboarding prompt 的基础。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少 onboarding guide 导出。
- 主要缺口: Markdown 生成函数、导出菜单入口、中英文文案和测试。
- 后续设计重点: 按 UA `onboard-builder` 的结构映射到 Cards 模型，同时保持纯前端、纯函数、低风险。
