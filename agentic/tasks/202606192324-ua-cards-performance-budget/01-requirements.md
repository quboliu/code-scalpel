# 01 需求分析

## 文档信息

- Task ID: 202606192324-ua-cards-performance-budget
- 需求标题: UA Cards 大图性能预算与缓存一致性
- 日期: 2026-06-19
- 负责人: Worker J
- 关联需求/工单: 用户指定任务；基线 `main` = `e754a020`

## 1. 需求背景

### 1.1 业务背景

UA Cards 正在接入 Understand Anything 风格的 knowledge/domain 图能力。全量 UA 数据进入后，节点、边、搜索候选、导出 SVG/PNG 与 knowledge force layout 的规模会明显高于当前小样本，前端必须在大图场景下有明确预算和可解释的失败行为。

### 1.2 触发原因

当前 helper 以正确性优先实现功能闭环，但多处对大图规模没有显式上限：路径查找 BFS、Fuse 搜索候选构建、SVG/PNG 导出图拼接、knowledge force layout 计算都可能在主线程上处理全量数据。

### 1.3 当前痛点

- 大图路径查找没有 BFS 访问上限，可能一次遍历大量边。
- Domain/Knowledge 搜索每次查询都重新构建候选和 Fuse 索引，没有规模预算与缓存边界。
- SVG/PNG 导出对当前图直接生成完整 SVG，knowledge 导出还会触发布局计算，过大时可能冻结页面。
- Knowledge layout 每次按 graph/options 运行 force simulation，缺少 deterministic cache key 或 memo helper。

## 2. 目标与非目标

### 2.1 目标

- 为路径、搜索、导出和 knowledge layout 建立纯函数级性能预算。
- 预算超限时 fail-closed：返回 `disabledReason`、`null` 或空结果，不生成静默错误图。
- 给 knowledge layout 增加 deterministic cache key / memo helper，避免相同输入重复计算。
- 覆盖 focused Vitest：预算边界、cache 命中、过大图保护。
- 只在允许边界内做少量接线，业务语义保持不变。

### 2.2 非目标

- 不做移动端适配或移动端组件改动。
- 不改 Tour/Learn、Layout、Command 相关组件。
- 不部署、不 push、不运行 Docker Compose。
- 不改数据库、公共 API、鉴权、生产配置或部署脚本。
- 不把 Understand Anything 参考仓库的业务语义搬进本切片。

## 3. 用户故事（User Stories）

1. 作为阅读大项目图谱的用户，我希望路径查找在超大图下明确禁用或受限，以便页面不会因为一次 BFS 卡死。
2. 作为在 UA Cards 中搜索知识/领域节点的用户，我希望搜索在可承载规模内保持结果正确，在超预算时 fail-closed，以便不会看到不完整却看似正确的结果。
3. 作为导出图谱的用户，我希望 SVG/PNG 导出遇到过大图时明确失败而不是冻结页面或生成错图，以便知道需要缩小范围后再导出。
4. 作为维护前端性能的工程师，我希望 knowledge layout 有稳定 cache key 和 memo helper，以便相同输入不会重复跑昂贵布局。
5. 作为并行 worker，我希望本任务只修改明确边界内的 helper 与测试，以便不会覆盖其他 worker 的工作。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 搜索 query、PathFinder 起止节点、导出命令。
- 系统输入: structural/domain/knowledge 图节点和边、React Flow viewport、locale。
- 依赖输入: UA 参考源码路径 `/home/quboliu/WorkSpace/Test/Understand-Anything` 仅作语义参考，本任务不直接复制。

### 4.2 输出

- 页面/接口输出: 搜索结果、路径结果、导出结果；预算超限时返回可解释状态或 `null`。
- 数据输出: 新增/调整纯函数返回值、cache key、memoized layout 结果。
- 日志/指标输出: 本切片不新增运行时日志或监控。

## 5. 影响范围

### 5.1 涉及模块

- UA Cards helper：路径查找、搜索、导出、knowledge layout。
- UA Cards tests：focused Vitest。
- 少量接线：仅允许在 `CardsKnowledgeGraphCanvas.tsx` 或 `CardsGraphView.tsx` 接入性能 helper。

### 5.2 涉及接口

- 前端内部 TypeScript helper 接口，不涉及后端 API。

### 5.3 涉及配置

- 不涉及配置。

### 5.4 涉及数据/存储

- 不涉及持久化数据或数据库 schema。

### 5.5 涉及部署/运维

- 不部署，不跑 compose。

## 6. 约束条件

- 技术约束: 优先实现可测试纯函数；预算超限不能产生静默错图；保持现有小图交互正确性。
- 时间约束: 本切片聚焦性能预算与缓存，不扩展到移动端或业务语义。
- 兼容性约束: 现有 helper 调用方应尽量保持兼容；新增行为必须由测试覆盖。
- 安全/权限约束: 不触碰无关脏文件；完成后 commit 但不 push。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 阈值过低导致中等项目功能被禁用 | 用户体验下降 | 中 | 选择保守但宽松的默认预算，并集中在 helper 常量中 |
| 阈值过高仍可能卡顿 | 性能保护不足 | 中 | 对导出、BFS、layout 分别设独立预算，测试覆盖边界 |
| Cache key 未覆盖输入差异 | 复用旧布局 | 低 | key 包含节点/边关键字段和 layout options，并测试不同输入 miss |
| 修改调用方过多影响并行 worker | 合并冲突 | 中 | 只改允许 helper 与少量性能接线 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | PathFinder 有图规模和 BFS 预算 | 超过预算返回 `disabledReason` 或 `null`，边界测试通过 | 1 |
| AC-2 | Knowledge/Domain 搜索有预算保护 | 超预算 fail-closed，预算内结果保持既有语义 | 2 |
| AC-3 | SVG/PNG 导出有大图保护 | 超预算返回 `null`，不触发布局或 SVG 拼接 | 3 |
| AC-4 | Knowledge layout 有 deterministic memo | 相同 graph/options 命中 cache，不同输入重新计算 | 4 |
| AC-5 | 验证闭环 | 相关 Vitest 通过；必要时 build 通过或记录未跑原因 | 5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 用户已明确移动端暂不做；不 push、不部署、不 compose。
- 是否存在阻塞: 无。
