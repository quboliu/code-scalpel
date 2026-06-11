# 03 方案设计

## 文档信息

- Task ID: 202606111208-m7-map-layout-p2
- 需求标题: M7 地图级确定性布局 P2
- 日期: 2026-06-11
- 负责人: Codex

## 1. 设计目标

- 让后端预计算布局成为 V2 图谱第一路径。
- 将 L1 社区聚合封装为稳定 API 合约。
- 将边渲染固定为分类定形纯函数，不引入寻路。
- 增量重排只影响必要社区，保留全量重算兜底。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 前端直接读节点 `properties.layout_*` 和 Neo4j 派生结构 | 改动小 | 泄漏存储形态，版本逻辑分散 | 否 |
| B | API 归一化 layout 字段与 L1 聚合 DTO，前端只消费稳定契约 | 边界清晰，便于换渲染层 | 后端 DTO 与查询要补齐 | 是 |
| C | 增量后仍全量重算 | 简单 | 不满足未受影响社区稳定 | 否 |
| D | 增量入口冻结社区锚点，只重排受影响社区；结构剧变全量重算 | 符合 ADR，稳定性可测 | 需要扩展变更节点集合与查询 | 是 |

## 3. 最终方案

### 3.1 API

- `GET /projects/:id/graph` 保持原路径，响应新增:
  - `graph_version`
  - `layout_version`
  - 节点顶层 `layout_x/layout_y/community_id/layout_version`
- 新增 `GET /projects/:id/graph/layout/communities`:
  - `graph_version`
  - `layout_version`
  - `communities: [{id,x,y,node_count,internal_weight,external_weight}]`
  - `community_edges: [{community_a,community_b,semantic_class,edge_count}]`
- layout_version 取本次节点样本或 L1 派生结构中的最新一致版本；无布局时为空字符串。

### 3.2 前端

- API 类型扩展 layout 字段与 L1 响应。
- V2 同时请求 graph 与 L1 communities。
- 若 `graph_version === layout_version` 且有坐标，则进入预计算路径；否则显示“布局生成中”并保留现有 ELK 降级。
- 语义缩放:
  - L1: 使用 communities + community_edges 渲染社区节点和聚合干线，线宽 `log(edge_count)`。
  - L2: 点击社区后过滤该 community 内文件/符号节点，优先使用后端坐标；边为曼哈顿正交折线，平行边 lane offset 稳定。
  - L3: 选择文件后显示文件内符号；边为直线或固定曲率短贝塞尔。
- 每级视图先做视口近似裁剪，再套边数硬上限；超限时用 `+N` 聚合提示节点/边。

### 3.3 增量局部重排

- 扩展 `IncrementalWriteStats`，记录 `AddedNodeIDs/ModifiedNodeIDs/RemovedNodeIDs`。
- 新增 layout 增量输入结构 `IncrementalChangeSet` 与入口，支持:
  - 受影响社区集合；
  - 冻结已有社区锚点；
  - 包增删阈值触发全量重算；
  - 未受影响社区复用旧坐标。
- Neo4j layout precomputer 新增 `ComputeProjectLayoutIncremental`。
- Worker 指纹增量路径在 Neo4j 写入后调用增量布局；旧 job success 后全量异步触发保留为兜底。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | API layout 字段与 L1 communities | AFK | P1 | 1, 3, 4 | Go API 单测 |
| S-2 | V2 预计算布局消费与降级提示 | AFK | S-1 | 1, 2, 3 | `npx tsc --noEmit`, `npm run build` |
| S-3 | 分类定形边与边数上限 | AFK | S-2 | 2 | 前端构建与代码路径说明 |
| S-4 | 增量局部重排入口与 worker 接缝 | AFK | P1 | 5 | Go 单测 |
| S-5 | 验证与报告 | AFK | S-1..S-4 | 全部 | 必跑命令与 `/tmp/m7-p2-report.md` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 接口 | graph 响应新增 layout 与版本字段 | 向后兼容 |
| 接口 | 新增 L1 communities endpoint | 前端不理解 Neo4j 派生结构 |
| 前端 | V2 map layout 模式 | 预计算坐标优先，ELK 降级 |
| 前端 | 纯函数边几何 | L1/L2/L3 各自定形 |
| 后端 | layout 增量入口 | 受影响社区局部重排 |
| Worker | 增量写入后接布局 | 失败不影响分析成功 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /api/v1/projects/:id/graph`
- 请求: 维持 `max_nodes`
- 响应: 新增 graph/layout 版本字段与节点 layout 字段。
- 兼容性: 旧字段不变。

- 路径: `GET /api/v1/projects/:id/graph/layout/communities`
- 请求: 无必填 query。
- 响应: L1 community DTO。
- 兼容性: 新增接口。

### 6.2 数据结构变更

- Go: 扩展 `IncrementalWriteStats` 携带变更节点 id。
- Go: 新增 layout 增量 change set/options/result 结构。
- TS: 扩展 `GraphNode/GraphData` 与新增 `GraphLayoutCommunities`。

### 6.3 配置变更

- 增量结构剧变阈值用 layout options 默认值，P2 不新增外部配置项。

## 7. 兼容性影响

- 向后兼容: JSON 新增字段不破坏旧客户端。
- 前端兼容: 缺 layout 字段时走现有 ELK。
- 数据兼容: 只使用 P1 新增属性和派生节点；无迁移。
- 部署兼容: 不新增服务和外部依赖。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| L2/L3 数据仍受 graph 采样限制 | 局部视图不完整 | 报告明确 P3 前需补查询 | P3 perf 与页面抽样 |
| Worker 双触发布局 | 额外计算 | 增量路径失败不阻断，全量异步仍可兜底 | 布局耗时指标 |
| 前端边数上限隐藏信息 | 用户误解 | 显示 `+N` 聚合提示 | 前端实际使用反馈 |

## 9. 回滚方案

### 9.1 回滚条件

- V2 构建失败或页面无法降级。
- 增量重排破坏未受影响社区稳定性。

### 9.2 回滚步骤

1. 停用 V2 预计算路径，保留 ELK 降级。
2. Worker 回退为全量 `ComputeProjectLayout`。
3. 忽略新 L1 API，不删除 Neo4j 数据。

### 9.3 回滚影响

- 地图级稳定性回退到 P1 后端数据可用但前端不消费的状态；分析功能不受影响。

## 10. 验证方案

### 10.1 构建验证

- `GOCACHE=/tmp/go-build-cache-m7-p2 go build ./...`
- `cd web/app && npx tsc --noEmit`
- `cd web/app && npm run build`

### 10.2 测试验证

- `GOCACHE=/tmp/go-build-cache-m7-p2 go test ./...`
- 增量不变性单测覆盖未受影响社区坐标逐字节不变。
- API 单测覆盖响应字段。

### 10.3 冒烟验证

- 本次不启动服务、不跑 docker；以构建和单测为门禁。

### 10.4 监控观察点

- P3 实跑前关注布局耗时、节点规模、降级命中率、React Flow L1/L2/L3 帧率。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 限定在用户指定足迹内，不碰 legacy G6 与无关模块。
- 需补充事项: P3 前需要补真实大项目性能实跑与按社区/视口分页 API。
