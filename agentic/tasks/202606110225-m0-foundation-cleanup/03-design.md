# 方案设计：M0 地基清尾

## 总体策略

- 工作分支：worktree `../code-scalpel-m0`，分支 `refactor/m0-foundation-cleanup`（worktree 在仓库父目录；worktree 内绝不起落 root 卷的 compose——本任务验证以 build/test 为主，live 冒烟在合回 main 后于主栈执行）。
- 切片独立提交：每个切片一个 commit，全部通过后 rebase 合回 main，主栈部署冒烟，push。
- 实施分三波派发（按文件冲突面隔离）：**波 1** = S1 + S2 + S4（互不相交，均不触 router.go）；**波 2** = S3（触 router.go 接线与 config/compose）；**波 3** = S5（最大面积，独占 router.go 与前端）。S7 由主会话亲自执行（live DB 操作不外派）。
- 模型分档：S2/S4 机械改动与 S1/S3/S5 实施均派 sonnet subagent，主会话（Fable 5）负责切片设计、diff 审查与最终验证。

## 切片设计

### S1 planner 退场

- 删除 `pkg/agent/planner.go`；`engine.go` 移除 planner 字段与构造注入；`loop.go` 删除 `runPlannerBased` 及 fallback 分支——native 路径不可用时返回明确错误（错误信息指明「provider 不支持 tool_use，不受支持」），不再静默降级。
- `provider_registry.go`：provider 能力声明中 tool_use 为硬性要求，注册/解析不支持的 provider 时报错拒绝。
- `types.go` / `context_manager.go` 清理 planner 专属类型与引用；`engine_test.go`、`loop_test.go`、`provider_registry_test.go` 同步改写（删除 planner 行为断言，新增「不支持即拒绝」断言）。
- 验证：`go build ./... && go test ./pkg/agent/...`；全库 `grep -ri planner` 仅余历史文档。

### S2 drawchat 陈旧注释清理

- `pkg/api/drawchat/service.go:52-59` engine 字段注释改写为现状（runUnified 为唯一路径，conversation_id 缺失时以 nil convID 跑单轮）；全文件扫一遍同类陈旧表述。
- 验证：`go build ./pkg/api/drawchat/`；`grep -n strangler` 该包零命中。

### S3 Unified QA 常开

- 删除 `internal/config/config.go` 的 `UnifiedQAEnabled`；`unified_qa.go` 的 `SetUnifiedQARunner` 去掉 `enabled` 参数（runner 注入即生效）；`handler.go:385` 分支收口为 unified 唯一路径。
- 旧 text-to-Cypher QA 路径删除前先取证对等性：确认 unified 循环可覆盖旧路径全部对外行为（请求/响应契约、SSE 事件形态）；若旧路径中存在被 unified loop 以 tool 形式复用的底层能力（如 text2cypher 工具函数），保留底层函数、仅删 QA 编排层。
- `deployments/docker-compose.yml:169` 删除环境变量；相关测试同步。
- 验证：`go build ./... && go test ./pkg/api/graph/...`；合回 main 后 live 冒烟 Graph QA 一问一答。

### S4 visibility 词表清尾

- `pkg/api/market/service.go`：修正 `listPublicDiagramParadigms` 重复字面量（`IN [Public, Public]` → `visibility = Public` 单值等式）；`:72,84,181,340-343` 注释按二元词表改写。
- 测试 DDL `default 'system'` → `'public'`：market/service_test.go、diagramparadigm/service_test.go、drawchat/paradigm_inject_test.go、agent/engine_recovery_test.go。
- `migrate_visibility_collapse.go` 保留（历史迁移记录）。
- 验证：`go test ./pkg/api/market/... ./pkg/api/diagramparadigm/...`；全库 grep visibility 语境下 `'system'` 仅余迁移脚本。

### S5 advisor → cody 全面更名

- 后端：`pkg/api/advisor/` 整包更名 `pkg/api/cody/`（包名、路由前缀 `/advisor/*` → `/cody/*`）；`pkg/agent/advisor.go` → `cody.go`（`AdvisorEngine` → `CodyEngine`），**删除 `codyHeadToAdvisor` DTO 适配层**，直接使用统一会话 DTO；`internal/models/advisor.go` 结构体删除（表已 drop，适配层删除后无消费者）；`router.go` 引用与 rate limiter key（`advisor_public` → `cody_public`）更名。
- 前端：`useAdvisorStore.ts` → `useCodyStore.ts`（含 store 名、类型名）；`components/advisor/` 并入 `components/cody/`；API 路径常量 `/advisor/*` → `/cody/*`；全部 import 更新。
- 不保留任何兼容别名/重定向（无线上用户，一次切净）。
- 验证：后端 build + test；前端 `next build`；合回 main 后 live 冒烟 Cody 对话（SSE 流、会话列表）。

### S7 space-backfill 清零退役

- 主栈以 `space-backfill` 模式跑一次 worker，至 `SELECT count(*) ... blob_id IS NULL AND content_text != ''` 为 0（SQL 证据落 commands.md）。
- 删除 `cmd/worker/main.go` 的 `space-backfill` 模式分支与 `runSpaceBackfillWorker`；compose 与文档如有引用同步清理。
- 验证：清零 SQL 证据 + `go build ./cmd/worker/`。

## 兼容性与回滚

- 无线上用户：API 路由更名与开关删除不留兼容层。
- 回滚单位 = 切片 commit，任一切片出问题单独 revert 不牵连其余。
- S7 的数据迁移不可逆（content_text → CAS blob），但 backfill 本身为既有生产路径、且迁移后读路径已走 blob，风险已被既有验证覆盖。

## 验证方案（汇总）

1. 每切片：build + 包级测试（切片 commit 前置门禁）。
2. 全部切片完成：`go build ./... && go test ./...`（unit 层）+ 前端 `next build`。
3. 合回 main 后主栈 `compose up -d --build server worker frontend`，live 冒烟：Cody 对话（/cody/* + SSE）、Draw 对话、Graph QA、`/market` 列表、前端 frontend-verify 门禁。
4. 验收清单逐条核对 01-requirements「验收（症状级）」。
