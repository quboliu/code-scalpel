# 02 现状分析

## 文档信息

- Task ID: 202606191109-ua-cards-louvain-containers
- 需求标题: Cards 视图 fallback container 改为 Louvain 社区发现
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Cards 图谱构建流程调用 `deriveCardsContainers` 派生 container。
- 关键服务: 无后端服务改动。
- 关键页面: Cards 图谱视图。
- 配置位置: `web/app/package.json` 已包含 `graphology` 与 `graphology-communities-louvain`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainers.ts` | Cards container 派生与 container 边聚合 | 是 |
| `web/app/src/__tests__/codesets/ua-cards-containers.test.ts` | Cards container 单元测试 | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/lib/louvain.ts` | `_v2` UA 原型迁移 Louvain 包装 | 否，仅参考 |
| `web/app/package.json` | 已声明 Louvain 相关依赖 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Cards 节点与边
  -> deriveCardsContainers
  -> folder 分组可用时输出 folder container
  -> folder 分组不足或过度集中时输出 community container
  -> 单节点 container 抑制为 ungrouped
```

### 2.2 关键调用说明

- `groupByFolder` 根据节点 path 去掉公共目录前缀，再按第一层目录分组。
- `shouldFallbackToCommunity` 在 bucket 太少或单 bucket 过度集中时切到 community fallback。
- `communityContainers` 当前调用 `connectedComponents`，只按连通分量分组。

## 3. 当前实现机制

### 3.1 功能行为

- folder 分组正常时，输出 `container:folder:<name>`。
- fallback 到 community 时，输出 `container:community:<index>` 与 `Cluster A/B/...`。
- 节点总数达到阈值时，单节点 container 被移入 `ungrouped`。

### 3.2 关键逻辑

- `connectedComponents` 构造无向邻接表，遍历所有连通分量。
- 连通分量排序按最小 node id，节点排序按 `localeCompare`。
- container 最终按 `name` 再 `id` 排序。

### 3.3 已有保护/约束

- 空节点直接返回空结果。
- 缺失 source/target 或自环边在 connected-components 中被忽略。
- 单节点 container 抑制减少 container 噪音。

## 4. 已知问题

- connected-components 无法处理弱连接桥，一条边会把两个高内聚社区合并。
- community id 使用遍历 index，后续算法替换后需要避免库内部社区编号造成抖动。
- 当前测试只覆盖断开的两个分量，未覆盖弱桥、孤点和重复调用确定性。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards container fallback 算法。
- Cards container 单元测试。

### 5.2 相关接口

- 不涉及 HTTP API 或后端接口。

### 5.3 相关配置

- 现有依赖足够，不需要新增配置。

### 5.4 相关表结构 / 存储结构

- 不涉及。

## 6. 上下游影响

### 6.1 上游依赖

- 输入节点必须有稳定 id。
- 输入边可为有向关系，但 community fallback 会作为无向关系参与模块度社区发现。

### 6.2 下游影响

- Cards container 节点、展开状态和聚合边会使用新的 community 分组结果。
- folder 分组路径仍保持原行为，不影响正常 folder container。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，connected-components 过于粗糙。
- 主要缺口: 缺少 Louvain / 模块度社区发现、弱桥保护、确定性社区编号测试。
- 后续设计重点: 使用现有 Louvain 依赖，稳定输入、稳定社区重编号，并补齐聚焦测试。
