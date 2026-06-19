# 02 现状分析

## 文档信息

- Task ID: 202606191215-map-geojson-project-meta
- 需求标题: Map GeoJSON 输出项目元信息
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/graph/map_geojson.go` | 生成 map GeoJSON body 与缓存 | 是 |
| `pkg/api/graph/map_geojson_test.go` | GeoJSON contract 测试 | 是 |
| `pkg/api/graph/knowledge_graph_types.go` | 已有 UA project meta 类型 | 否 |

## 2. 当前数据流 / 调用链

```text
GetMapGeoJSON
  -> loadAccessibleProject 只鉴权，返回值被丢弃
  -> LatestLayoutVersion
  -> mapGeoCache[projectID] 按 layout version 命中
  -> computeMapGeoJSON
  -> buildMapGeoJSON
  -> geoFeatureCollection.Properties 只含 layoutVersion / scale / world / counts
```

## 3. 当前实现机制

- GeoJSON body 是读时派生缓存，缓存 key 实际只看 layout version。
- `buildMapGeoJSON` 是纯函数，适合扩展 `properties.project` 并测试 contract。
- UA Knowledge graph 已有 `CardsUaProjectMeta` 和 `cardsUaProjectMeta` 逻辑，可作为字段语义参考。

## 4. 已知问题

- 前端已支持 `properties.project`，但后端 map geojson 未提供。
- 只按 layout version 缓存会导致项目名称/描述变更无法反映到 body。

## 5. 上下游影响

- 上游: `projects` 表、`jobs` 表。
- 下游: Cards model `parseProjectMeta`、Project Overview 面板。

## 6. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 缺少后端 project meta producer 和缓存失效维度。
- 后续设计重点: 低成本补元信息，不重算布局，不破坏 GeoJSON feature contract。
