# 01 需求分析

- **task-id**：202607071430-cards-search-projection
- **级别**：A（Cards 前端模块重构，影响搜索派生但不改后端接口）
- **来源**：Cards UA 对照矩阵 S-3 Search feature module 后续；上一轮已完成 Cards i18n 统一。

## 背景

`CardsGraphView.tsx` 仍承担结构图、知识图、领域图三种搜索派生：结构图搜索结果、结构图可见高亮、container 命中数、知识图高亮、领域图结果，以及最终 search dropdown 选择。主文件因此需要知道每个图谱模式的搜索 adapter 和 container 投影细节，继续扩大浅 interface。

## 目标

1. 把 Cards 搜索投影抽成独立 module；
2. `CardsGraphView` 只调用一个 search projection interface，拿到 `query`、结果、高亮集合与 container 命中数；
3. 保持现有结构图 / 知识图 / 领域图搜索行为不变；
4. 为后续接 semantic adapter 或统一状态真源集中 seam。

## 非目标

- 不改变搜索输入 UI；
- 不改变排序、limit 或 fuzzy/semantic 算法；
- 不接新后端接口；
- 不做移动端视觉改版。

## 验收标准

- `CardsGraphView.tsx` 不再直接 import 三套搜索 adapter；
- 现有 Cards 搜索相关测试通过；
- `npm run typecheck`、Cards 子集测试、全量测试通过；
- 任务文档和 `commands.md` 完整。
