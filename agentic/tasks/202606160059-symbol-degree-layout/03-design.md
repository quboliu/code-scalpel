# 设计方案

## 候选方案

### 方案一：只把排序改成 degree

在现有黄金角径向算法上，把排序主键从 Kind/LOC 改为 degree。

优点是改动小。缺点是没有解决容器特殊锚点，也没有提升均匀性；不符合用户要求的“一步到位”。

### 方案二：统一 visible symbol 布局 + 中心向外 best-candidate 布局

所有可见符号，包括有成员的容器符号，都进入同一个布局队列。队列按 degree 降序排列。落点采用“中心向外 + 多候选最大最小距离”策略：每个 rank 对应一个逐步向外的目标半径，在多个候选方向中选择与已放置点最疏离的位置，从而保证中心优先并改善均匀性。

优点是统一、确定性、与关系路网同源，能直接满足本次需求。缺点是视觉变化较大，需要同步更新测试和前端碰撞排序。

### 方案三：完整 Poisson / Lloyd 多轮松弛

对文件 province 做采样，执行 Poisson disk 或 Lloyd relaxation，再按中心距离分配符号。

优点是几何上更强。缺点是实现复杂度和计算成本更高，且容易让 degree rank 与最终距离松弛互相拉扯；当前后端读时生成 GeoJSON，不适合引入过重计算。

## 最终方案

采用方案二。

## 关键规则

- degree 定义：同一批 `RelEdge` 中，符号作为 source 或 target 出现一次即计 1；按 `src/dst/relType` 去重。
- 排序主键：degree 降序。
- 排序次键：Kind 优先级、LOC 降序、StartLine、Name、ID，保证确定性。
- 容器符号：不再特殊放到成员 bbox 顶部，而是作为普通 visible symbol 参与统一布局；仍保留 `memberCount` 和 `isContainer` 属性。
- 布局中心：优先使用文件 box 中心；若不在 province 内，使用最大 ring centroid 或 nearest valid point。
- 落点策略：rank 0 放中心；rank 1..n 从中心向边界扩展，每个 rank 生成多个候选点，选择距离已放置点最近距离最大的候选点。
- 种子矩形：继续提供给路由器，但改为围绕锚点生成，避免边界 clamp 导致锚点漂移。
- 前端碰撞：`symbol-sort-key` 改为 degree 优先，layoutRank/LOC/容器作为次级因素。

## 变更点

- `symbolLayout` 从 leaf 语义升级为 visible symbol seed/anchor 语义。
- 新增 degree/rank 输出。
- `buildRooms` 统计 degree 并传入布局。
- `buildRooms` 合并普通 symbol 与 container symbol 输出路径。
- 前端 symbol 层排序使用 degree。

## 验证方案

- 运行 `go test ./pkg/api/graph`。
- 运行前端类型检查或相关构建命令。
- 如本机服务可用，部署后对 `/codesets/[id]/graph` 做真实前端冒烟，确认 symbol feature 和路网仍存在。

