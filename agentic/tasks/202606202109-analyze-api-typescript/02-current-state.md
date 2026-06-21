# 02 现状分析

## 文档信息

- Task ID: 202606202109-analyze-api-typescript
- 日期: 2026-06-20

## 1. 完整路由路径（analyze 请求 → worker-ts）

下面是从 HTTP 入口到 worker-ts 子进程的端到端调用链，逐跳标注代码位置与 typescript 现状：

| 跳 | 位置 | 行为 | typescript 现状 |
| --- | --- | --- | --- |
| 1. HTTP 入口 | `pkg/api/job/handler.go:40 Create()`，路由注册 `pkg/api/job/handler.go:210 projects.POST("/:id/analyze")` | 绑定 + 解析请求 | OK |
| 2. **请求校验** | `pkg/api/job/dto.go:14` `CreateJobRequest.Language` tag `binding:"required,oneof=go java python c cpp rust"` | gin 校验语言 | **GAP：typescript 被 oneof 拒绝（400）** |
| 3. 业务 | `pkg/api/job/service.go:71 Create()` | 建 `models.Job{Language: req.Language}`，校验 owner / 活动 job 冲突 / 源指纹 | 语言无关，OK |
| 4. 入队通知 | `pkg/api/job/service.go:145` `q.NotifyJobReady(ctx, req.Language)` | pg_notify 唤醒 worker | 语言无关，OK |
| 5. 频道命名 | `pkg/queue/postgres_queue.go:215 JobReadyChannel(language)` = `"job_ready_" + language` | typescript → `job_ready_typescript` | OK |
| 6. worker 启动 | `cmd/worker/main.go:79-86`（`LANGUAGE` env，compose 设 `LANGUAGE=typescript`） | 决定本 worker 语言 | OK |
| 7. analyzer 注册 | `cmd/worker/main.go:93` `analyzer.DefaultRegistry.Register(typescript.New(...))`；注册键由 `pkg/analyzer/typescript/analyzer.go:48 Language()` 返回 `"typescript-tsc"` | 注册 TS 分析器 | OK |
| 8. 引擎 flag | `cmd/worker/main.go:107` `TypescriptEngine: cfg.Worker.TypescriptEngine`（compose 设 `CS_TYPESCRIPT_ENGINE=true`） | 打开 TS 引擎路由 | OK |
| 9. **路由解析** | `cmd/worker/main.go:112` `analyzer.Resolve(registry, "typescript", flags)` → `pkg/analyzer/router.go:54`：`(LanguageTypescript||LanguageJavascript) && TypescriptEngine` → `registry.Get("typescript-tsc")` | 语言 → 分析器 | OK |
| 10. 频道监听 | `cmd/worker/main.go:210` `queue.JobReadyChannel(lang)` = `job_ready_typescript` | 与第 5 跳一致 | OK |
| 11. 取 job | `pkg/queue/postgres_queue.go:50` `AND language = ?` | 按精确语言认领 | OK（前提：该语言有 worker） |
| 12. 实际分析 | `pkg/analyzer/typescript/analyzer.go:70` fork `node /opt/worker-ts/index.js --source ... --emit proto` | 调 worker-ts | OK（Track 1 修复的 `index.ts`） |
| 13. 部署 | `deployments/docker-compose.yml:550 worker-ts-runtime`，`LANGUAGE=typescript` + `CS_TYPESCRIPT_ENGINE=true`，监听 `job_ready_typescript` | TS worker 服务 | OK，已存在 |

## 2. 关键结论

- **唯一缺口在第 2 跳（API 校验 oneof）**。第 3 跳到第 13 跳（业务、入队、频道、worker、注册、引擎 flag、路由、取 job、analyzer、compose）**全部已支持 typescript**。
- analyzer 层早已把 typescript / javascript 纳入：
  - `pkg/analyzer/analyzer.go:13-26` 常量 `LanguageTypescript = "typescript"`、`LanguageJavascript = "javascript"`，`SupportedLanguages()` 含二者。
  - `pkg/analyzer/router.go:54` 已处理 typescript/javascript → `typescript-tsc`（需 `TypescriptEngine` flag）。
  - `pkg/analyzer/router_test.go:48-50` 已有 typescript/javascript 路由测试（现有绿测，佐证路由可用）。
- worker-ts 的 `index.ts:124` 会按是否有 `.ts` 文件返回 `result.Language = "typescript" | "javascript"`，`SupportedExtensions` 含 `.ts/.tsx/.js/.jsx/.mts/.cts/.mjs/.cjs`——即 **tsx 与 js/jsx 文件都在一个 typescript job 内被处理**。

## 3. 其它带语言列表的位置（评估是否需改）

| 位置 | 内容 | 是否需改 | 理由 |
| --- | --- | --- | --- |
| `pkg/api/job/dto.go:14` | analyze 请求 oneof | **是** | 本任务核心缺口 |
| `pkg/api/project/dto.go:13` | 项目创建 oneof | **是** | 让 TS 项目能带 `language=typescript` 标签创建，成为一等公民 |
| `cmd/cli/platform.go:446` | `--language` flag 帮助串 | 是（一致性） | 文案列表应包含 typescript |
| `pkg/api/observability/service.go:620` | `[]string{"go","java","rust"}` 拉 worker pool 指标 | 否 | 仅指标展示用，且本就缺 python/c/cpp，属既有不完整、与本任务无关 |
| `web/app/src/app/(dashboard)/codesets/new/page.tsx:166-171` | 前端语言下拉（无 typescript） | 否（本任务） | 后端端到端范围外，记为 follow-up |

## 4. javascript 为何不加（重要决策依据）

- 第 11 跳 `pkg/queue/postgres_queue.go:50` 按 `language = ?` **精确**认领 job。
- 部署侧只有 `LANGUAGE=typescript` 的 worker（`deployments/docker-compose.yml:550`），**没有** `LANGUAGE=javascript` 的 worker。
- 若把 `javascript` 加进 oneof，用户可建 `language=javascript` 的 job → 入队 `job_ready_javascript` → 无 worker 认领 → **永久 pending 孤儿 job**。
- worker-ts 已能处理纯 JS / jsx 文件，但它们应归于一个 `language=typescript` 的 job 内被分析（混合或纯 JS 项目统一声明为 typescript）。

故本任务只加 `typescript`，不加 `javascript`，避免引入 footgun。

## 5. 已知问题 / 上下游影响

- 加宽 oneof 属向后兼容（只多接受 typescript，不影响既有六语言）。
- proto IR `language` 为自由 string（`proto/ir/v1/analysis.proto:18`），**无需** protoc/buf 重新生成。
- 无单测断言「typescript 被拒绝」，故无需修改既有测试以解除矛盾（已 grep 确认）。
