# 01 需求分析

## 文档信息

- Task ID: 202606191109-ua-cards-louvain-containers
- 需求标题: Cards 视图 fallback container 改为 Louvain 社区发现
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: 用户直接指派

## 1. 需求背景

### 1.1 业务背景

Cards 视图在没有后端 native UA community/container 产物时，会在前端根据节点与边派生 container。该 fallback 需要接近 Understand Anything 的社区分组语义，让用户在缺少后端分组产物时仍能看到可解释的局部结构。

### 1.2 触发原因

当前 community fallback 使用 connected-components。只要两个局部簇之间存在一条桥接边，就会被粗暴合并为一个 container，无法表达弱连接社区。

### 1.3 当前痛点

- 多簇关系图容易被桥接边合并成一个过大的 container。
- 孤点与弱连接节点需要稳定、可预测的 fallback。
- container 输出必须确定性，避免刷新时 id、排序或命名抖动。

## 2. 目标与非目标

### 2.1 目标

- 在 folder 分组不可用或过度集中时，优先用 Louvain / 模块度社区发现派生 community container。
- 保留 folder fallback 现有可解释性；社区 container 名称和 id 要稳定。
- 弱连接桥不应把全图粗暴合并为一个 container。
- 孤点输出稳定，并遵守现有单节点 container 抑制规则。
- 补充聚焦测试覆盖多簇、弱桥、孤点、确定性输出。

### 2.2 非目标

- 不修改 Knowledge 面板、文件浏览器面板或非 Cards container UI。
- 不改后端 schema、数据库、部署配置或 compose。
- 不引入新的复杂手写 Louvain 实现；优先使用现有依赖。

## 3. 用户故事（User Stories）

1. 作为查看 Cards 图谱的用户，我希望没有后端 community 产物时仍能按关系社区看到 container，以便快速理解代码模块边界。
2. 作为查看大型关系图的用户，我希望弱连接桥不会把所有节点合并成一个 container，以便识别真实的多个功能簇。
3. 作为反复刷新页面的用户，我希望 container id、名称与排序稳定，以便展开状态和视觉布局不随机跳变。
4. 作为查看稀疏图的用户，我希望孤点有稳定 fallback，以便不会出现不可解释的随机分组。

## 4. 输入与输出

### 4.1 输入

- 用户输入: Cards 图谱视图打开、展开或折叠 container。
- 系统输入: 前端 Cards 节点列表、关系边列表、节点 path。
- 依赖输入: `graphology` 与 `graphology-communities-louvain` 依赖。

### 4.2 输出

- 页面/接口输出: Cards 视图使用派生出的 container 节点与聚合边。
- 数据输出: `deriveCardsContainers` 返回稳定的 `containers` 和 `ungrouped`。
- 日志/指标输出: 本次不新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- Cards container fallback 派生逻辑。
- Cards container 相关单元测试。

### 5.2 涉及接口

- 不修改后端接口。
- 前端函数类型保持兼容。

### 5.3 涉及配置

- 不涉及配置改动。

### 5.4 涉及数据/存储

- 不涉及数据库或持久化存储。

### 5.5 涉及部署/运维

- 不涉及部署脚本或 compose。

## 6. 约束条件

- 技术约束: 使用现有 `graphology` / `graphology-communities-louvain`，避免手写复杂 Louvain。
- 时间约束: 聚焦 Cards container fallback 与测试。
- 兼容性约束: 保持 folder 分组优先策略与单节点抑制行为。
- 安全/权限约束: 不触碰鉴权、后端、生产配置。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Louvain 库返回社区编号不稳定 | container id 抖动 | 中 | 对社区按成员指纹重新稳定编号 |
| 弱桥测试数据不触发拆分 | 测试无法证明目标行为 | 中 | 使用两个内部高密度簇加单条桥接边 |
| 孤点被聚合进同一个 community | 输出不可解释 | 低 | 对缺失或负社区值分配稳定唯一社区，并保留单节点抑制 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 多簇关系分组 | fallback 能把多个关系簇分成不同 community container | US-1 |
| AC-2 | 弱桥不粗暴合并 | 两个强内聚簇加一条桥接边时，不输出单一大 container | US-2 |
| AC-3 | 孤点稳定 | 孤点进入稳定 `ungrouped` 或稳定单节点 fallback，不随机变化 | US-4 |
| AC-4 | 输出确定性 | 重复调用返回相同 container id、名称、排序和 nodeIds | US-3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户补充，边界已由任务说明限定。
- 是否存在阻塞: 无。
