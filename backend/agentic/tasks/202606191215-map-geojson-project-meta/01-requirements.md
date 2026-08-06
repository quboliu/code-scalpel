# 01 需求分析

## 文档信息

- Task ID: 202606191215-map-geojson-project-meta
- 需求标题: Map GeoJSON 输出项目元信息
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: Cards Project Overview 真实项目元信息

## 1. 需求背景

Cards Project Overview 前端已经支持读取 `MapGeoJSON.properties.project`，优先展示真实项目名称、描述、语言、框架和分析时间。但当前后端 map geojson 链路未明确产出该字段，生产页面仍可能只能显示统计 fallback。

## 2. 目标与非目标

### 2.1 目标

- `/projects/:id/graph/map/geojson` 的 `properties.project` 输出真实项目元信息。
- 元信息来源于 `projects` 表和最新成功 `code_analysis` job。
- GeoJSON 缓存能感知项目元信息变化，避免 stale body。
- 增加 Go 单元测试覆盖 project meta contract。

### 2.2 非目标

- 不新增数据库字段。
- 不推导 framework，暂时输出空数组。
- 不重算地图布局。

## 3. 用户故事

1. 作为 Cards 视图用户，我希望 Project Overview 显示真实项目名称和描述，以便知道当前地图对应哪个代码库。
2. 作为维护者，我希望 GeoJSON response 自带项目元信息，以便 Cards Overview 不依赖额外接口拼装。
3. 作为运维者，我希望缓存不会因为元信息更新而返回旧 body，以便页面展示和数据库一致。

## 4. 输入与输出

- 输入: 项目记录、最新成功 code_analysis job、layout version。
- 输出: GeoJSON `properties.project`。

## 5. 影响范围

- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_geojson_test.go`
- GeoJSON response contract

## 6. 约束条件

- 只增加可选 metadata，不破坏现有 feature contract。
- 鉴权仍由 `loadAccessibleProject` 控制。
- cache hit 仍应避免 Neo4j 重读，但需要在项目元信息变化时失效。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 缓存 key 只看 layout version | 项目描述更新后前端仍显示旧值 | 中 | cache key 包含 project updated_at 与 latest analysis meta |
| 最新 job 查询增加 DB 成本 | GeoJSON 首开前多一次轻量查询 | 低 | 只查最新成功 code_analysis，缓存命中仍不读 Neo4j |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | contract | `properties.project.name/description/languages/analyzedAt/gitCommitHash/frameworks` 存在且值正确 | 1, 2 |
| AC-2 | fallback | 无 job 时仍输出项目名称/描述和空数组 | 1 |
| AC-3 | cache | cache key 包含元信息版本，不只依赖 layout version | 3 |

## 9. 结论

- 是否进入现状分析: 是
- 需确认事项: 无
- 是否存在阻塞: 否
