# 03 方案设计

## 文档信息

- Task ID: 202606160410-graph-symbol-clearance
- 需求标题: 图谱地图符号标签避让与边界安全距
- 日期: 2026-06-16
- 负责人: Codex

## 1. 设计目标

- 消除包级标签在 symbol LOD 中遮蔽符号的问题。
- 让所有可见 symbol 满足“圆心到最近文件地块边界距离 `>= 2.5x`”。
- 保持文件标签既有样式和深 zoom 持续显示。
- 保持 focus 高亮复用既有 symbol/road 事实源，不额外造一套关系线。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只调整图层顺序，让 symbol 画在 package label 上面 | 改动小 | 仍然碰撞，不能保证 2.5x，也会让标签和符号互相压 | 否 |
| B | 包标签在 symbol LOD 退场，symbol 增加边界安全距和 per-symbol min zoom | 可全局解决遮蔽；小文件按可见条件延后出现；兼容文件标签 | 需要后端和前端同时改 | 是 |
| C | 重算所有文件地块大小，保证任意 zoom 都能容纳 2.5x | 理论最彻底 | 会影响整个地图版式和路网，风险过大且本轮不必要 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 后端布局阶段将符号候选点向文件地块内缩，优先满足参考 symbol LOD 下的 `2.5x` 边界安全距。
- 后端输出每个 symbol 的实际 `boundaryClearanceWorld` 和 `minSymbolZoom`。如果文件地块太小，低 zoom 下无法满足 `2.5x`，该 symbol 延后到满足条件的 zoom 后再显示。
- 前端 `symbol` layer filter 叠加 `zoom >= minSymbolZoom`。
- 前端 focus symbol 过滤器也叠加同一 zoom 条件，避免点击后强制显示尚不满足安全距的符号。
- 前端 `district-label` 增加 `maxzoom: zSym`，在 symbol LOD 退场；`building-label` 不退场，维持文件标签需求。

### 3.2 选择理由

- 遮蔽根因是 package label 与 symbol 共用空间，包标签在 symbol LOD 的信息价值低于具体符号。
- 2.5x 是视觉规则，按 zoom 和实际图标尺寸计算最直接。
- per-symbol min zoom 能处理数学上无法在低 zoom 满足安全距的小文件，避免假装所有文件都能容纳。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 后端 symbol 安全距属性 | AFK | — | 2 | `go test ./pkg/api/graph` |
| S-2 | 前端 LOD 与 focus 过滤 | AFK | S-1 | 1,2,3 | Next build + 浏览器冒烟 |
| S-3 | 预览部署 | AFK | S-1,S-2 | 1,2,3 | `3002` 页面和 `8082` API 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | symbol 布局增加安全距选项 | 让候选点尽量远离文件地块边界 |
| 接口 | symbol properties 增加 `boundaryClearanceWorld` / `minSymbolZoom` | 兼容新增字段 |
| 前端 | `district-label` 在 symbol LOD 退场 | 防包标签遮蔽符号 |
| 前端 | symbol/focus filter 使用 `minSymbolZoom` | 保证可见时满足安全距 |
| 文档 | 记录任务与验证 | 满足仓库工作流 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /api/v1/projects/:id/graph/map/geojson`
- 请求: 不变。
- 响应: symbol feature properties 新增可选字段。
- 兼容性: 旧前端忽略新增字段不受影响。

### 6.2 数据结构变更

- 无数据库结构变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 当前前端读取新增字段；旧数据缺字段时用默认 zoom。
- 数据兼容: 不改存储。
- 部署兼容: 仅需重建预览镜像。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 小文件符号出现较晚 | 用户需拉近看 | 这是满足 2.5x 的必要条件 | 冒烟检查 symbol 数和目标点 |
| 包标签退场后深 zoom 缺少包名 | 上下文减少 | 文件标签、面包屑、信息面板仍保留上下文 | 人工验收 |
| 公式与前端图标尺寸漂移 | 安全距不准 | 常量命名并加测试覆盖 | 测试和截图 |

## 9. 回滚方案

### 9.1 回滚条件

- 预览地图大量 symbol 不显示。
- graph map 页面出现运行时错误。

### 9.2 回滚步骤

1. 回退本任务 commit。
2. 重建 server/frontend preview 镜像。
3. 替换 `codescalpel-*-file-region-preview` 容器。

### 9.3 回滚影响

- 回到包标签可能遮蔽 symbol 的旧行为。

## 10. 验证方案

### 10.1 构建验证

- `docker build` server/frontend 预览镜像。

### 10.2 测试验证

- `go test ./pkg/api/graph`
- `go test ./pkg/api/...`

### 10.3 冒烟验证

- `curl http://127.0.0.1:8082/health`
- `curl -I http://127.0.0.1:3002/codesets/.../graph`
- `frontend-verify` 打开真实预览页面，收集 console error 和截图。

### 10.4 监控观察点

- 浏览器 console error。
- GeoJSON 中目标 symbol 与 label 的可见 LOD。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 后端 GeoJSON + 前端 MapLibre layer/filter + 预览部署。
- 需补充事项: 实施后用真实预览页面验证。
