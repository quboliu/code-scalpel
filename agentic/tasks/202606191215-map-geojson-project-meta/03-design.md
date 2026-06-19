# 03 方案设计

## 文档信息

- Task ID: 202606191215-map-geojson-project-meta
- 需求标题: Map GeoJSON 输出项目元信息
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- GeoJSON `properties.project` 与 UA Knowledge `project` 字段语义一致。
- cache key 纳入元信息版本。
- 单元测试覆盖纯函数 contract。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 map geojson 链路读取 project + latest code_analysis，构造 `CardsUaProjectMeta` | 数据来源清晰，前端无需额外请求 | 多一次 DB 查询 | 是 |
| B | 前端并行请求 `/projects/:id` 拼接 | 后端少改 | 前端加载链路更复杂，Overview 数据来源分裂 | 否 |
| C | 只在前端 fallback 用 appName | 无改动 | 无法满足真实项目信息 | 否 |

## 3. 最终方案

- `GetMapGeoJSON` 保留鉴权返回的 `project`。
- 新增 latest successful code_analysis meta 查询，读取 language、commit_hash、completed_at。
- 构造 `CardsUaProjectMeta`：
  - `name`: project name，空则 `Code graph`
  - `description`: project description，空则地图派生说明
  - `languages`: project language 或 latest job language，去重小写
  - `frameworks`: 空数组
  - `analyzedAt`: latest job completed_at，缺失则 layout version
  - `gitCommitHash`: latest job commit_hash，缺失则 layout version
- `buildMapGeoJSON` 接收 optional project meta 并写入 collection properties。
- map geojson cache entry 的 compare key 使用 layout version + project updated_at + latest analysis meta。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 后端 contract | AFK | — | 1, 2 | Go contract test |
| S-2 | 缓存元信息版本 | AFK | S-1 | 3 | helper test / code inspection |
| S-3 | 部署 smoke | AFK | S-1,S-2 | 1,2,3 | 3000 + live script |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 接口 | GeoJSON properties 新增 `project` | 向后兼容新增字段 |
| 代码 | map geojson producer | 构造 project meta 与 cache key |
| 测试 | GeoJSON contract test | 断言 properties.project |

## 6. 接口 / 数据结构 / 配置变更

- 接口路径: `GET /api/v1/projects/:id/graph/map/geojson`
- 响应: `properties.project` 新增对象字段。
- 配置: 无。

## 7. 兼容性影响

- 向后兼容: 新增字段，旧前端可忽略。
- 前端兼容: 当前 Cards 前端已能读取。
- 数据兼容: 无 migration。
- 部署兼容: 后端与前端均需重新部署才完整生效。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| job 查询失败导致 GeoJSON 失败 | 地图不可用 | 查询失败返回错误，保持 fail-closed，测试覆盖无 job fallback | API 500 日志 |
| metadata 过期 | Overview 展示旧信息 | cache key 包含 meta 版本 | live API body |

## 9. 回滚方案

1. 回退本任务 commit。
2. 重新构建后端和前端。
3. 重新部署 3000/8080。

## 10. 验证方案

- Go focused test: `go test ./pkg/api/graph -run TestBuildMapGeoJSONContract`
- 视情况运行 `go test ./pkg/api/graph`
- 部署后 curl GeoJSON，检查 `properties.project`
- Cards live smoke

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: map geojson response metadata。
- 需补充事项: 无。
