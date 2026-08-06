# 02 现状分析

## 文档信息

- Task ID: 202606160410-graph-symbol-clearance
- 需求标题: 图谱地图符号标签避让与边界安全距
- 日期: 2026-06-16
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/graph/map_geojson.go`
- 符号布局: `pkg/api/graph/map_symbol_layout.go`
- 文件地块几何: `pkg/api/graph/map_file_region.go`
- 前端图层: `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- 前端交互 focus: `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `map_geojson.go` | 输出 district/building/symbol/road GeoJSON | 是 |
| `map_symbol_layout.go` | 文件内 symbol 位置计算 | 是 |
| `style.ts` | MapLibre layer 和 LOD 规则 | 是 |
| `MapLibreView.tsx` | 点击 focus 过滤器 | 是 |
| `map_geojson_test.go` | graph map 回归测试 | 是 |

## 2. 当前数据流 / 调用链

```text
GET /graph/map/geojson
  -> computeMapGeoJSON
  -> buildMapGeoJSON
  -> buildFileRegions
  -> buildRooms / arrangeSymbolsInRegion
  -> 前端 fetchMapGeoJSON
  -> MapLibre buildLayers + wireInteractions
```

## 3. 当前实现机制

### 3.1 功能行为

- 包地块输出 `district` polygon 和 `districtLabel` point。
- 文件地块输出 `building` multipolygon 和 `buildingLabel` point。
- 符号输出 `symbol` point，前端用圆形字母徽章渲染。
- 点击符号时，focus 层用 allow-overlap 强制重绘选中符号与一跳邻居。

### 3.2 关键逻辑

- `districtLabel` 使用 `ringInteriorPoint(ring)`，倾向于岛屿内部最大空点。
- `arrangeSymbolsInRegion` 将高连接符号放在 `region.VisualCenter`，后续符号沿中心向外扩散。
- `district-label` layer 在 `symbol` layer 之后；focus layer 在最顶层。

### 3.3 已有保护/约束

- symbol 中心必须在 FileRegion 内。
- symbol 尺寸全局一致，随 zoom 变化。
- 文件标签已有 `minLabelZoom`，但不会在深 zoom 退场。

## 4. 已知问题

- `districtLabel:pkg/rag#0` 与 `NewContextAssembler` 完全同坐标。
- 全局 exact label-symbol 重合 114 对，28px 内潜在碰撞 1615 对。
- 当前符号布局没有以实际渲染圆直径为基准的边界安全距。
- focus 层可绕过普通 symbol 层碰撞结果，导致隐藏符号点击后才出现。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- graph map GeoJSON 生成。
- MapLibre LOD 与 symbol filter。

### 5.2 相关接口

- `GET /api/v1/projects/:id/graph/map/geojson`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无变更。

## 6. 上下游影响

### 6.1 上游依赖

- Neo4j symbol 和 relation 数据。
- 固化布局中的 file/package territory。

### 6.2 下游影响

- 前端 map layer 会读取新增 symbol properties。
- 旧客户端可忽略新增字段。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 标签和符号没有统一避让；符号没有安全距硬规则。
- 后续设计重点: 在 symbol LOD 让包标签退场，并用 per-symbol 可见 zoom 保障安全距。
