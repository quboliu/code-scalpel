# 05 交付总结与闭环

## 文档信息

- Task ID: 202606202109-analyze-api-typescript
- 需求标题: 让 analyze API 端到端接受 typescript
- 日期: 2026-06-20
- 级别: P（公共接口加宽，向后兼容，低风险）

## 1. 任务目标

让 `POST /api/v1/projects/:id/analyze` 接受 `typescript`，使 TS 项目成为一等公民（能走标准 API 触发分析），路由到既有的 worker-ts 分析器；不丢其它语言功能。

## 2. 完整路由路径（已查清）

```
POST /projects/:id/analyze (pkg/api/job/handler.go:40)
  └─ 校验 CreateJobRequest.Language  oneof   ← 唯一缺口（本次加 typescript）
  └─ service.Create → models.Job{Language} + queue.NotifyJobReady(language)
       └─ JobReadyChannel = "job_ready_" + language → job_ready_typescript
  └─ worker (cmd/worker/main.go, compose worker-ts-runtime: LANGUAGE=typescript, CS_TYPESCRIPT_ENGINE=true)
       ├─ 注册 typescript.New()（registry 键 "typescript-tsc"）
       ├─ analyzer.Resolve("typescript", {TypescriptEngine:true})
       │     └─ router.go:54 typescript+flag → registry.Get("typescript-tsc")
       ├─ Dequeue WHERE language = 'typescript'
       └─ typescript Analyzer fork node /opt/worker-ts/index.js  ← Track 1 修复的 index.ts
```

结论：除第一跳的 API 校验外，**第 2 跳至 worker-ts 全链路早已支持 typescript**。

## 3. 变更说明（已完成项）

| 文件 | 变更 | 说明 |
| --- | --- | --- |
| `pkg/api/job/dto.go` | `CreateJobRequest.Language` oneof 增 `typescript` | analyze API 接受 typescript（核心） |
| `pkg/api/project/dto.go` | `CreateProjectRequest.Language` oneof 增 `typescript` | TS 项目可带正确 language 标签创建 |
| `cmd/cli/platform.go` | `--language` 帮助串增 typescript | 文案一致性 |
| `pkg/api/job/dto_test.go` | 新增 | 断言 typescript 接受 / 六语言不退化 / javascript 不接受 / 非法值拒绝 |
| `pkg/api/project/dto_test.go` | 新增 | 同上（项目创建，含空值 omitempty） |

**未改（且不应改）**：proto IR（language 为自由 string，无需 protoc/buf 重新生成）、queue / worker / router / registry / analyzer / compose `worker-ts-runtime`（均已支持 typescript）。

## 4. 关键决策

- **只加 typescript，不加 javascript**：worker 按 `language = ?` 精确认领 job，部署侧只有 `LANGUAGE=typescript` worker，无 `LANGUAGE=javascript` worker。加 javascript 会产生永久 pending 的孤儿 job。worker-ts 已能处理纯 JS / jsx / tsx 文件，它们应归于一个 `language=typescript` 的 job 内被分析。
- **不改 router/registry**：沿用既有「引擎变体键（typescript-tsc）+ TypescriptEngine flag」范式，与 java-jdt / java-sootup / rust-analyzer 一致，compose 已设 flag。

## 5. 是否 P 级

是。属公共接口（analyze API 请求契约）变更。但本质为 oneof **加宽**——只多接受 typescript，不拒绝任何原先接受的值，向后兼容、无 schema 变更、无数据迁移，风险低。风险评估 / 回滚 / 灰度 / 监控点见 03-design 第 8-10 节。

## 6. 验证结果（闭环验收）

- `go build ./...`：通过。
- `go test ./pkg/api/job/... ./pkg/api/project/... ./pkg/analyzer/...`：全部通过。
- 新增校验单测 `LanguageValidation`（job + project）：通过，直接证明新行为。
- 既有 `TestResolve` typescript/javascript 路由子用例：通过，证明 worker 侧路由未退化。
- `go vet`：通过。
- 详见 04-verification.md（含真实输出）。

## 7. 交付边界与后续 follow-up

- **live 端到端冒烟未跑**：受 worktree 纪律限制（绝不在 worktree 跑 docker compose）。需在主栈执行：建 language=typescript 项目 → 上传 TS 源码 → `POST /analyze` → 确认 worker-ts 认领并产出图谱。下游链路已逐跳确认 + 路由测试佐证，预期可直接打通。
- **前端项目创建下拉缺 typescript 选项**（`web/app/src/app/(dashboard)/codesets/new/page.tsx`）：本任务为后端范围，未改。建议后续加 `<option value="typescript">TypeScript</option>` 使 UI 路径也可用。
- **observability worker pool 列表**（`pkg/api/observability/service.go:620` `[]string{"go","java","rust"}`）：既有不完整（本就缺 python/c/cpp），与本任务无关，未改。

## 8. 闭环结论

本任务核心目标已达成并落地：analyze API 端到端接受 typescript，路由复用既有 worker-ts，六语言零退化，代码级证据齐备（build + test + vet 全绿，含针对性单测）。属已闭环交付；唯一遗留为主栈 live 冒烟与前端下拉两项 follow-up，已明示边界。
