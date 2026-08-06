# 02 现状分析

## 文档信息

- Task ID: 202606121225-artifact-status-overview
- 需求标题: 产物状态条重定义并迁至概览页
- 日期: 2026-06-12
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/router.go` 注册 graph、artifact、space 等 API handler。
- 关键服务: `pkg/api/artifact/service.go` / `pkg/api/artifact/rerun.go` 管理 artifact 列表、runs、lexicon exports 与轨道重跑；`pkg/api/graph/service.go` 提供 `GetLayoutCommunities` 和 `RebuildProjectLayout`。
- 关键页面: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` 是概览页；`web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` 是术语册页。
- 配置位置: 暂无配置改动。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/artifact/dto.go` | artifact API 响应 DTO | 是 |
| `pkg/api/artifact/service.go` / `status.go` | artifact read service 与产物状态聚合 | 是 |
| `pkg/api/artifact/handler.go` | artifact HTTP handler 与路由 | 是 |
| `pkg/api/router.go` | 服务注入与 handler 装配 | 是 |
| `pkg/api/graph/service.go` | layout version 查询与 rebuild 既有实现 | 否 |
| `web/app/src/lib/api.ts` | 前端 API 类型和 client | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` | 概览页 Profile 渲染与项目统计 | 是 |
| `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` | 术语册页旧状态条位置 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
概览页
  -> GET /projects/:id/artifacts/status
  -> artifact.Service.GetProductStatus
  -> jobs / analysis_runs / artifact_runs / graph.Service.GetLayoutCommunities
  -> 四格产品状态
```

### 2.2 关键调用说明

- `POST /projects/:id/artifacts/tracks/:track/rerun` 已存在，支持 `enrich|lexicon|profile|diagram`。
- `POST /projects/:id/graph/layout/rebuild` 已存在，由 graph service 调用 layout precomputer。
- `GET /projects/:id/graph/layout/communities` 已存在，返回 `graph_version` 与 `layout_version`。

## 3. 当前实现机制

### 3.1 功能行为

- Profile Card 合一痕迹存在：`MigrateArtifactReadmeToProfile` 把 `readme` 轨迁移为 `profile`；worker 注册 `profile/lexicon/diagram` 轨；概览页已有 Profile Card Markdown 渲染与 profile rerun 调用。
- 术语册页旧状态条位于 `lexicon/page.tsx`，展示 `enrich/lexicon/profile/diagram` 四轨，并在术语册页触发 `api.artifacts.rerunTrack`。
- 概览页原本只有 job 统计、Profile Card 和活动时间线，没有产品口径产物状态。

### 3.2 关键逻辑

- graph service 的 `buildProjectVersion` 用最新成功 code analysis job 的 `completed_at` 生成 graph version。
- layout communities 返回的 `layout_version` 来自 Neo4j `LayoutCommunity` 版本。
- artifact 三格可从 `artifact_runs` 按 track 读取最新 run 状态。

### 3.3 已有保护/约束

- artifact service 已有 `findProjectForRead`/`findProjectForWrite` 权限校验。
- graph service 已有 read/owner 权限校验；layout rebuild 仅 owner 可触发。
- artifact rerun 会拒绝同版本同轨 pending/running 的重复入队。

## 4. 已知问题

- 旧产物状态条仍在术语册页，展示内部四轨。
- 概览页尚无产品口径四格产物状态。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 后端 artifact API/service。
- 后端 graph layout API/service。
- 前端 overview 页面和 lexicon 页面。

### 5.2 相关接口

- `POST /projects/:id/artifacts/tracks/:track/rerun`
- `GET /projects/:id/graph/layout/communities`
- `POST /projects/:id/graph/layout/rebuild`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `jobs`: 最新 `code_analysis` job 表示分析主状态。
- `analysis_runs`: `graph_write_status` 可补充图谱写入失败/进行中状态。
- `artifact_runs`: 读取 `enrich/profile/lexicon/diagram` 最新 run。
- Neo4j `LayoutCommunity`: 存储 `layout_version`，供 layout communities 接口返回。

## 6. 上下游影响

### 6.1 上游依赖

- 分析任务状态。
- Artifact 轨道运行状态。
- 图谱布局版本查询。

### 6.2 下游影响

- 概览页新增状态四格。
- 术语册页移除项目级状态条。

## 7. 现状结论

- 当前方案是否满足需求: 原实现不满足，已通过本任务改造。
- 主要缺口: 原先缺少产品口径聚合状态接口和概览页四格展示；旧状态条位置不正确。
- 后续设计重点: 后端集中聚合状态，前端只渲染产品状态并接重跑入口。
