# 02 现状分析

- **task-id**：202607071430-cards-search-projection

## 现状证据

- `CardsGraphView.tsx` 当前约 1253 行；
- 搜索相关派生集中在 `CardsGraphView.tsx` 中间段：
  - `q = query.trim().toLowerCase()`;
  - structural search result limit；
  - structural results；
  - structural hit IDs + container hit counts；
  - knowledge hit IDs；
  - domain search source/results；
  - 根据 `graphViewMode` 选择 dropdown results。

## 问题

1. **Locality 不足**：搜索语义、container 展示投影和三种图谱模式选择散在主 view module；
2. **Interface 过宽**：`CardsGraphView` 需要知道结构图、知识图、领域图搜索 adapter 的具体组合顺序；
3. **后续扩展成本高**：接真正 semantic adapter、搜索性能预算或状态真源时，需要同时改主 view、hooks、adapter。

## 约束

- 工作树已有非本轮改动（`package*.json`、`openapi`、`CLAUDE.md`、runtime-config 文档、`vitest.config.ts`），本轮不触碰；
- 不重启 / 部署 `:3000`；
- 保持 Cards 搜索行为与测试断言不变。
