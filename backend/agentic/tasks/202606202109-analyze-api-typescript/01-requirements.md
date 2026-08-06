# 01 需求分析

## 文档信息

- Task ID: 202606202109-analyze-api-typescript
- 需求标题: 让 analyze API 端到端接受 typescript
- 日期: 2026-06-20
- 负责人: Claude Opus 4.8 (1M context)

## 1. 背景

近期 Track 1 修复了 TypeScript 包归属逻辑（`deployments/docker/worker-ts/index.ts`：按目录归包 + 排除 `node_modules` / 编译器 lib）。但该修复**无法在 live 体现**，原因是：

- `POST /api/v1/projects/:id/analyze` 的请求体 `CreateJobRequest.Language` 校验 oneof = `go java python c cpp rust`——**不接受 typescript**。
- TS 分析能力**已存在**于 worker-ts（`deployments/docker/worker-ts/`）及 Go 侧 `pkg/analyzer/typescript`，但 analyze API 这一入口把 typescript 挡在门外。

结果：用户无法通过标准 API 触发 TS 项目分析，Track 1 的修复也就没有可达的调用路径来验证。

## 2. 目标与非目标

### 目标

- analyze API（`POST /projects/:id/analyze`）接受 `typescript`，使 TS 项目成为一等公民，能走标准 API 触发分析。
- typescript 请求按既有机制路由到已存在的 worker-ts 分析器（root-cause 真接线，不是 hack）。
- 不丢功能：go / java / python / c / cpp / rust 六种语言的既有路由与校验不退化。

### 非目标

- 不改 worker-ts 的分析逻辑（Track 1 已修，本任务只打通入口）。
- 不改 proto IR（`language` 字段本就是自由 string，非 enum，无需重新生成）。
- 不新增 `javascript` 作为独立 job language（详见现状分析：无 `LANGUAGE=javascript` worker，会产生无人认领的孤儿 job）。
- 不改前端语言下拉框（本任务范围为后端端到端；前端作为后续 follow-up 记录）。

## 3. 用户故事

- 作为平台用户，我创建了一个 TypeScript 项目并上传源码，我希望调用 `POST /projects/:id/analyze` 时 body 传 `{"language":"typescript"}` 能被接受（返回 201 而非 400），从而触发 TS 语义图谱分析。
- 作为平台运维，我希望 typescript 的 job 能被既有的 `worker-ts-runtime`（`LANGUAGE=typescript`）正常认领并完成分析，无需新增部署。
- 作为既有 go/java/... 用户，我希望本次改动不影响我现有的分析流程。

## 4. 输入输出

- 输入：`POST /api/v1/projects/:id/analyze`，body `CreateJobRequest`，新增可接受值 `language=typescript`。
- 输出：成功时返回 `201 Created` + `JobResponse`（`language=typescript`）；后续由 worker-ts 完成分析、写入图谱。

## 5. 影响范围

- API 校验层：`pkg/api/job/dto.go`（analyze 请求 oneof）、`pkg/api/project/dto.go`（项目创建 oneof，使 TS 项目可带正确 language 标签创建）。
- CLI 帮助文案：`cmd/cli/platform.go`（`--language` flag 帮助串，一致性更新）。
- 下游（queue / worker / analyzer / 路由 / compose）：**已支持 typescript，无需改动**（见 02 现状分析）。

## 6. 约束

- 遵守仓库工程纪律（先分析后实施，5 份文档 + commands.md，新加坡中文）。
- 在隔离 worktree 内只做 `go build` + `go test`，**绝不**跑 docker compose / 不部署。
- 根因接线，不丢功能。

## 7. 风险

- 公共接口（analyze API 请求契约）变更——属 P 级。但本质是 oneof **加宽**（只多接受一个值，不拒绝任何原先接受的值），向后兼容，风险低。
- 若误加 `javascript`，会产生无 worker 认领的孤儿 job——本任务明确不加。

## 8. 验收标准

- `go build ./...` 通过。
- `pkg/api/job`、`pkg/api/project`、`pkg/analyzer` 相关 go test 通过。
- 校验层确实接受 typescript（新增针对性测试或现有测试佐证）。
- 文档 5 份 + commands.md 齐备；commit 符合规范。
