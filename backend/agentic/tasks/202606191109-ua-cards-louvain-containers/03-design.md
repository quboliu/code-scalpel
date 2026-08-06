# 03 方案设计

## 文档信息

- Task ID: 202606191109-ua-cards-louvain-containers
- 需求标题: Cards 视图 fallback container 改为 Louvain 社区发现
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 将 Cards community fallback 从连通分量升级为 Louvain 社区发现。
- 保持 folder 优先、单节点抑制、输出排序等既有契约。
- 对 Louvain 输出做稳定化，避免刷新时 container id 抖动。
- 测试证明弱桥、多簇、孤点和确定性行为。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 继续 connected-components，只加桥边过滤 | 改动小 | 仍然是启发式，无法表达模块度社区 | 否 |
| B | 手写 Louvain 或自定义社区发现 | 可完全控制 | 复杂、风险高、违背已有依赖优先约束 | 否 |
| C | 使用 `graphology` + `graphology-communities-louvain`，再稳定化输出 | 贴近 UA 原型，依赖已存在，改动集中 | 需要处理库编号稳定性 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 在 community fallback 中构造排序后的无向 `graphology` 图。
- 忽略缺失端点、自环和重复无向边。
- 调用 `graphology-communities-louvain` 取得 node id 到 community 编号的映射。
- 将 Louvain 返回值按社区成员集合重新排序并生成稳定 container id：先按成员数量降序，再按成员 id 指纹升序。
- 对未得到有效 community 的节点按 node id 分配稳定唯一社区，再由既有单节点抑制逻辑决定是否成为 `ungrouped`。

### 3.2 选择理由

- 符合任务要求，使用项目已有 Louvain 依赖，不引入新依赖。
- 排序建图与社区重编号能降低刷新抖动。
- 保留原 folder 分组优先级，避免改变已有可解释路径分组。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Louvain fallback 替换 connected-components | AFK | — | US-1, US-2 | 多簇与弱桥单元测试 |
| S-2 | 稳定输出与孤点 fallback | AFK | S-1 | US-3, US-4 | 孤点与重复调用确定性单元测试 |
| S-3 | 任务文档与本地提交 | AFK | S-1, S-2 | 全部 | 04/05 文档、commit hash |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cards community fallback 算法 | 使用 Louvain 替换 connected-components |
| 接口 | 无 | 不改公开 HTTP 或后端接口 |
| 配置 | 无 | 复用既有依赖 |
| 部署 | 无 | 不涉及 compose 或部署脚本 |
| 文档 | 任务闭环文档 | 按 AGENTS.md 记录 01-05 与 commands |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: `deriveCardsContainers` 输入输出类型保持不变。

### 6.2 数据结构变更

- 不新增对外数据结构。
- 内部增加社区 bucket 与稳定排序逻辑。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 函数签名保持兼容。
- 前端兼容: Cards container UI 消费同一结构。
- 数据兼容: 不读写持久化数据。
- 部署兼容: 无部署变更。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Louvain 对小图或稀疏图输出单节点社区 | 产生过多 container | 保留既有单节点抑制 | 单元测试中的 `ungrouped` |
| 社区编号受输入顺序影响 | 刷新抖动 | 排序输入并按成员集合重新编号 | 确定性测试 |
| 关系边有方向但 Louvain 按无向处理 | 与边方向语义有差异 | container 社区发现只用于结构聚合，聚合边仍保留方向 | 聚合边现有测试 |

## 9. 回滚方案

### 9.1 回滚条件

- 聚焦测试失败且无法在本任务边界内修复。
- Cards community fallback 出现明显错误分组或性能异常。

### 9.2 回滚步骤

1. 回退本任务 commit。
2. 恢复 connected-components fallback。
3. 重新运行 Cards container 聚焦测试。

### 9.3 回滚影响

- 回滚后会恢复弱桥粗暴合并的旧行为，但不会影响后端或持久化数据。

## 10. 验证方案

### 10.1 构建验证

- 时间允许时运行相关 web 测试；不跑 compose。

### 10.2 测试验证

- 聚焦运行 `ua-cards-containers.test.ts`。
- 时间允许时运行相关 Codesets Cards 测试。

### 10.3 冒烟验证

- 本次改动为纯算法与单元测试，不启动前端服务；以聚焦单元测试作为最小必要验证。

### 10.4 监控观察点

- 无新增线上指标；观察 Cards container 数量、展开状态稳定性与弱桥图分组结果。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Cards container fallback 算法、相关类型与测试、任务文档。
- 需补充事项: 无。
