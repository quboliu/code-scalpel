# 方案设计

## 候选方案

### 方案 A：前端用 relEdge 几何临时匹配 bundle 段

前端扫描 `relEdge` 的坐标，把相邻点量化后拼出 segment key，再过滤 bundle。

- 优点：后端改动小。
- 缺点：把路由分段契约泄漏到前端，量化规则重复，容易与后端漂移。

### 方案 B：后端在 relEdge 上下发 segmentIds（选定）

后端在生成 `relEdge` 时，用同一套 `segID` 规则记录该关系经过的 `bundle` segment ID；`bundle` feature 同时公开 `segmentId`。前端点击 symbol 时合并一跳 `segmentIds`，用 MapLibre filter 高亮主 source 中的 bundle feature。

- 优点：RelationshipPath 的事实源在后端；前端只做渲染和交互；契合 ADR 0024。
- 缺点：需要补后端测试，处理 fallback 路由一致性。

### 方案 C：一次性引入持久化 Map Road Artifact

新增表存 `RoadSegment[]`、`RelationshipPath[]`、实体索引。

- 优点：最符合最终架构。
- 缺点：涉及数据库结构和产线迁移，超出当前快速修复边界，风险较高。

## 最终方案

采用方案 B，作为 ADR 0024 的最小垂直切片。

## 数据契约

- `bundle` feature 增加：
  - `segmentId`: 与 feature ID 后缀同源的稳定段 ID。
  - `roadSegmentId`: 完整 RoadSegment ID，格式暂用 `bundle:<scope>:<idPrefix>:<segmentId>`，与 feature ID 一致。
- `relEdge` feature 增加：
  - `segmentIds`: 该关系经过的完整 RoadSegment ID 数组。
  - `pathId`: 稳定关系路径 ID，格式 `path:<rel>:<source>|<target>`。

## 前端行为

- `buildGraphIndex()` 读取 `relEdge.segmentIds`，建立一跳关系路径索引。
- 点击 symbol：
  - 默认包含所有一跳关系类型。
  - 合并出入边的 `segmentIds`。
  - 设置 `road-bundle-highlight` / `road-bundle-highlight-arrow` 图层 filter，只高亮命中的 `roadSegmentId`。
  - 保留 symbol ring、symbol label、所在 file 高亮和信息框。
  - 不再向 `FOCUS_SOURCE` 注入 LineString；`focus-edge-line` / `focus-edge-arrow` 保留为空源过渡，但不作为点击态关系线。
- 右键关系类型菜单仍可过滤一跳关系集合，过滤结果同样走 RoadSegment 高亮。

## 路由接入修正

文件内 `fileRouter` 继续使用路由列和信道做 bundling，但每条 intra RelationshipPath 的首尾点改为真实符号中心：

- 起点：源符号真实中心。
- 接入：源符号中心到源路由列/房间边缘的 access stub。
- 中段：既有文件内信道 Dijkstra 路径。
- 接出：目标路由列/房间边缘到目标符号真实中心的 access stub。

access stub 仍写入 `bundle` RoadSegment，并由 `segmentIds` 引用；这不是独立 focus 线，而是同一条关系路径在深缩放下的接入段。

## 实施切片

1. 后端补 `segmentId` / `roadSegmentId` / `segmentIds` / `pathId` 属性。
2. 后端测试覆盖 bundle 与 relEdge 的路径段归属。
3. 前端新增 road bundle highlight 图层。
4. 前端点击 symbol 改为高亮 bundle RoadSegment，不注入 focus line。
5. 前端信息框关系数据保留，并附带路径段数量摘要。
6. 修正文件内路由 access stub，保证高缩放下 RoadSegment 贴到符号中心。
7. 跑 Go 测试、前端检查、真实页面症状级验证。

## 兼容性

- GeoJSON 属性是 additive，旧消费者不受影响。
- 独立 focus source/layer 暂不物理删除，避免大范围重构；但点击态不再写入 focus edge feature。
- 若某条 relEdge 缺 `segmentIds`，该关系只参与信息框和符号邻居高亮，不画临时线。

## 回滚

- 前端可回滚到旧 `FOCUS_SOURCE` 注入逻辑。
- 后端新增属性可被忽略，不影响旧渲染。

## 验证方案

- `go test ./pkg/api/graph -run 'Test.*Map.*|Test.*Bundle.*'`
- `npm`/`pnpm` 前端类型检查或 lint，按仓库可用脚本执行。
- 使用现有或新增 Puppeteer 脚本验证：
  - 点击 symbol 后 `focus-edge-line` rendered features 为 0。
  - `road-bundle-highlight` rendered features 大于 0。
  - 信息框存在且内聚性指标仍显示。
