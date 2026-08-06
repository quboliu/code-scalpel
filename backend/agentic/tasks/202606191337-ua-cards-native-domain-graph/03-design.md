# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只让前端 Domain PathFinder 用 existing projection | 快 | 仍没有 native source | 不采用 |
| B | 新增后端 DomainGraph endpoint + 前端 adapter，Domain canvas 支持 native/fallback | 垂直闭环，风险可控 | 需要多文件改动 | 初步采用 |
| C | 直接重写 Domain view 为完全不同 UA 原生布局 | 最接近最终态 | 一轮风险大，容易打断已有体验 | 后续 |

## 2. 最终方案

- 后端:
  - 新增 `CardsUaDomainGraphResponse`、node/edge/layer/tour DTO。
  - `GetCardsUaDomainGraph` 复用 project 权限、`latestGraphAnalysisVersion`、Neo4j facts。
  - 构建:
    - package 或 lexicon domain 聚合为 `domain`。
    - package 级/入口点聚合为 `flow`。
    - 文件或关键 symbol 聚合为 `step`。
    - package-domain 关系为 `contains_flow`，flow-step 为 `flow_step`，跨 domain 调用为 `cross_domain`。
- 前端:
  - 新增 `cardsUaDomainApi` 和 `cardsUaDomainAdapter`。
  - `CardsGraphPage` 并行 optional fetch DomainGraph，与 Knowledge source 一样 fail-open。
  - `CardsDomainGraphCanvas` 支持 `nativeDomainGraph`，无 native 时保留现有 projection。
  - `CardsGraphView` Domain PathFinder 使用 native domain graph source；无 native 时保留 unsupported/fallback 语义。
  - Domain overview 不再把上百节点交给浏览器端 ELK 全量布局，改用确定性概览网格；Domain detail 仍可用 ELK，小图保持 UA 风格布局。
  - Export/Tour 共用 native DomainGraph，避免 Domain 视图仍导出结构图或展示结构图导览。
- 测试:
  - Go builder focused tests。
  - TS API/adapter/PathFinder/export/domain mode tests。

## 3. 回滚

可回滚本任务 commit；前端在 native DomainGraph missing/invalid 时仍保留旧 projection，不会影响原结构图与 Knowledge 图。

## 4. 后续增强

- DomainGraph 当前是 Neo4j code facts 的 read model；后续可并入 Lexicon domain、Profile selected version、空间文档标签。
- Domain overview 目前是稳定网格，后续可改成后端预计算 layout 或 worker-side 大图布局，避免主线程计算。
