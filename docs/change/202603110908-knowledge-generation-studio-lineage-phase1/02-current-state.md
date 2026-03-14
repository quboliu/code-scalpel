# 202603110323-knowledge-generation-studio-lineage-phase1 现状分析

## 当前功能实现位置

- Artifact 模型：
  - `internal/models/generation_artifact.go`
- Artifact API：
  - `pkg/api/artifact/dto.go`
  - `pkg/api/artifact/service.go`
  - `pkg/api/artifact/handler.go`
- Studio 页面：
  - `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- 前端 API 类型与请求：
  - `web/app/src/lib/api.ts`

## 关键代码路径

当前 artifact/revision 相关主路径为：

1. revision run 创建
   - `POST /artifacts/:id/revisions`
   - `pkg/api/artifact/handler.go`
   - `pkg/api/artifact/service.go`
   - `pkg/api/generation/service.go`
2. artifact 持久化
   - `pkg/generation/orchestrator.go`
   - 持久化 `version_no` 与 `parent_artifact_id`
3. Studio 展示
   - `api.artifacts.list(projectId, { page: 1, page_size: 8 })`
   - 页面从平铺 artifact 卡片中选择一个 artifact 进入详情区

## 数据流/调用链

- generation run 成功后，orchestrator 持久化 `generation_artifacts`
- revision run 通过 request_config 传递 `parent_artifact_id`
- child artifact 写入后带上递增的 `version_no`
- Studio 通过 `/projects/:id/artifacts` 拉取最近 artifact 列表
- 选中 artifact 后再请求：
  - `/artifacts/:id/content`
  - `/artifacts/:id/report`
  - `/artifacts/:id/feedback`

## 已知问题

- Studio 只展示最近 artifact 平铺列表，没有真正的 lineage 视图
- 用户只能看到 `vN` 和可能存在的 revision badge，但无法快速判断整条 revision chain
- `parent_artifact_id` 目前只在详情字段中原样展示，可读性差
- 当前 artifacts 查询默认 `page_size=8`，并不保证能覆盖完整 lineage

## 与本次需求相关的模块、接口、配置、表结构

### 表结构

- `generation_artifacts`
  - `id`
  - `project_id`
  - `generation_run_id`
  - `version_no`
  - `parent_artifact_id`

### 已有接口

- `GET /projects/:id/artifacts`
- `GET /artifacts/:id`
- `GET /artifacts/:id/content`
- `GET /artifacts/:id/report`
- `GET /artifacts/:id/feedback`
- `POST /artifacts/:id/revisions`

### 缺口

- 缺少 `GET /artifacts/:id/lineage` 这类独立 lineage 查询接口
- 缺少面向 lineage 的前端聚合与导航组件

## 可能受影响的上下游

- 上游：artifact revision 创建逻辑本身不应受影响
- 下游：Studio artifact workspace 将新增 lineage 视图，但 content/report/activity 仍沿用现有查询
- 验证：需要至少覆盖 Go 编译与前端构建，确保新增 API 与 UI 无回归
