# 202603112048-cli-analyze-force-unchanged-phase1 现状分析

## 当前功能实现位置

- CLI 入口：
  - `cmd/cli/main.go`
- 平台 CLI 具体实现：
  - `cmd/cli/platform.go`
- 后端 Job API DTO：
  - `pkg/api/job/dto.go`
- 后端 Job API handler：
  - `pkg/api/job/handler.go`
- 后端 Job service：
  - `pkg/api/job/service.go`
- CLI 文档：
  - `docs/cli.md`

## 关键代码路径

当前相关主路径为：

1. CLI `projects analyze`
   - `cmd/cli/platform.go`
2. API 请求体
   - `pkg/api/job/dto.go`
   - 已存在 `Force bool`
3. 后端任务创建
   - `pkg/api/job/service.go`
   - `req.Force == false` 时会执行 unchanged-source 守卫
4. 冲突响应
   - `pkg/api/job/handler.go`
   - 返回 `409`，`error_code = source_unchanged`

## 数据流/调用链

- CLI 解析 `projects analyze` 参数
- CLI 发送 `POST /projects/:id/analyze`
- 后端读取 `CreateJobRequest`
- service 检查当前 source fingerprint 与最近成功任务的 `commit_hash`
- 若未变化且 `Force == false`，返回 `SourceUnchangedError`
- handler 将其序列化为 `409` 冲突响应

## 已知问题

- CLI 当前没有 `--force` 参数
- CLI 当前没有针对 `source_unchanged` 的专门提示
- 用户只能看到底层化的 `api error (409): Source archive unchanged`
- 后端能力已经存在，但 CLI 没有接出，导致前后端能力不一致

## 与本次需求相关的模块、接口、配置、表结构

### 相关接口

- `POST /api/v1/projects/:id/analyze`

### 已有数据结构

- `pkg/api/job/dto.go`
  - `CreateJobRequest`
  - 已包含 `Force bool`

### 不涉及内容

- 无数据库 schema 变更
- 无部署配置变更

## 可能受影响的上下游

- 上游：CLI 使用者的分析重跑体验
- 下游：后端任务创建逻辑本身不应变化
- 文档：CLI 用法示例需要同步更新
