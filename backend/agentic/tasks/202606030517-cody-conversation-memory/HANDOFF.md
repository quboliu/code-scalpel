# HANDOFF — 对话 Composer 收口 + Agent 会话记忆/上下文管理

最后更新：2026-06-03。状态：composer 四切片**已全部 land**；会话记忆 bug **研究全部就绪、待你拍板实施范围后开工（未写码）**。

---

## 一句话现状
1. SiYuan 启发的「对话框 `@` 引资源 / `/` 调能力」= **ADR 0015**，draw/doc/code-agent/Cody 四表面全部实现+merge+push+live 验证通过（console error 全 0）。
2. 过程中发现 **Agent 会话失忆 bug**（Cody 同一会话里忘了自己刚画的图、自我否认）→ 诊断 + 全表面审计 + Claude Code 源码对标 + 可移植规格**全部完成**，等你定实施范围就能派实施。

---

## A. 已完成并 land（composer，ADR 0015）—— origin/main HEAD = `84a50eb0`
task: `agentic/tasks/202606030216-composer-mention-slash/`（01-05 + commands 齐全，已闭环）

- 设计：ADR `docs/adr/0015-composer-mention-and-slash-command.md`（含 §三-bis Cody 修订）；词表 CONTEXT.md「对话 Composer」簇。
- 切片 1 draw（`4b51283`/`83c8ac8`）、切片 2 doc（`6c896d0`）、切片 4 code-agent（`3f4f01e`）、切片 3 Cody（`84a50eb0`）。
- 共享组件 `web/app/src/components/composer/`（Composer + 注册表 + 托盘 chip + 两级选择器）。
- 后端结构化 `references[]`/`command` + per-kind resolver（owner 严校 Fork-first + 预算 inline + codeset 句柄）：`pkg/api/drawchat/references.go`、`pkg/agent/references.go`、`pkg/api/doccreation/references.go`。
- live 实测：四表面 `@`（owner-scoped 分组候选→托盘 chip）+ `/`（内置 + 各表面 live skill）+ console 0；Cody 稳定全集 registry + 自动 `@codeset` 默认引用。

### ⚠️ 唯一开口（composer 侧待补）
**`/` 列表的「分组 + 页相关排序」未实现**（Cody 决策要的，slice-3 因约束没碰 `components/composer/*` 而留下）。需作为**共享 Composer 增强**做（改 `MentionPopover` 渲染 + 支持多 targetType skill 拉取），draw/doc/code/Cody 都受益。详见 `202606030216-.../slice3-cody.md §3.5`。主控（我）收尾，不必再派 subagent。

---

## B. 进行中（本任务）—— Agent 会话记忆 / 上下文管理：研究就绪，待实施
task: `agentic/tasks/202606030517-cody-conversation-memory/`（01/02/03 + `cc-context-port-spec.md` 已写；**无代码改动**）

### B.1 根因（已实锤，file:line）
**每轮 loop 空起 `messages`，从不回放历史**：`pkg/agent/loop.go:157`（runStreamingNativeToolUse）/`:397`（runNativeToolUse）/`:926`（runPlannerBased）均 `messages := []Message{TextMessage(RoleUser, query)}`。`pkg/agent/advisor.go Chat()` 只查会话存在性（`:57`），**从不读 `AdvisorMessage` 行喂模型**——历史已落库但读回路径断了。

### B.2 全表面审计结论（3 个坏，校正了"只有 2 个"的初判）
| 表面 | loop | 持久化 | 回放 | 判定 |
|---|---|---|---|---|
| Cody 顾问 | 共享 `loop.go` | ✅ AdvisorMessage | ❌ | 🔴 坏 |
| Project Ask `/projects/:id/agent/ask` | 共享 `loop.go` | ❌ 无表 | ❌ | 🔴 坏（且无持久化，需建表） |
| **Draw 对话** `/draw-agent/chat` | bespoke `drawchat/service.go` | ✅前端 | ❌ `dto.go:24 History 被 ignored` | 🔴 坏（审计误判 N/A，已纠正；前端 useDrawAgentChat 全程会话化） |
| Graph QA `/codesets/:id/qa` | bespoke `rag/agent_qa.go` | ❌前端 task store | ✅ 后端 `AskQuestion(...history)` 接 | 🟡 基本OK，跨刷新不留 |
| Skill 运行 / Doc 生成 | strategy 单发 | — | N/A | ✅ 设计即单发 |

**修法两类**：共享 loop 一处修 → 覆盖 Cody+Ask；Draw 单独把前端 History 喂进 `drawchat` prompt。

### B.3 Claude Code 对标 + 可移植规格（已落库）
- `cc-context-port-spec.md`（1396 行，从 CC 2.1.88 源码扒，带 file:line + Go 模板）。要点：
  - **全量历史回放**每轮（`query.ts`）；JSONL transcript + parentUuid 链 resume。
  - **token 预算**：4:3 估算；auto-compact 阈值 = 窗口 − 33k（20k 输出保留 + 13k buffer），约 93%；3 次失败熔断。
  - **microcompact**（无模型，截断旧 tool 输出，每轮 eager）vs **full compaction**（Haiku 9 段式摘要 + compact boundary marker 落盘）。
  - **prompt cache**：forked agent 复用父 cache（~10x 降本）；压缩后重置 lineage。
  - 内存三层：extractMemories（跨会话）/ in-window compact / AgentSummary。

### B.4 拟定方案（03-design）：`pkg/agent/contextmanager` 共享层，三阶段
- **Phase 1**（修 bug）：历史回放 + token 预算窗口（保留最近、丢最旧）。**这步即可消除失忆**。落点 `pkg/agent/contextmanager/budget.go` + `loop.go` 起手前置历史 + 各入口加载自己持久化的历史；Draw 接同一层把 History 喂进 prompt；Ask 需先建会话表。
- **Phase 2**：Haiku 9 段式压缩 + boundary 落库（超长会话不丢史）。
- **Phase 3**：prompt cache 断点降本。

---

## C. ⛔ 待你拍板（恢复后第一件事）—— 我问到一半你要关机
1. **实施范围**：Phase 1（只修 bug，推荐）/ Phase 1+2 / 全三阶段？
2. **Draw 是否纳入这一轮**（推荐纳入，是你点名的坏表面）。
3. 关联子问题：Project Ask 需**新建会话持久化表**才能记忆（Cody/Draw 已有持久化）——Ask 要不要这轮一起、还是先做已持久化的 Cody+Draw？
（我倾向：Phase 1 + Cody&Draw 先修+验证，Ask 建表与 Phase 2/3 作快速跟进。但等你定。）

---

## D. 恢复入口（直接从这里继续）
- 读本文件 + `03-design.md` + `cc-context-port-spec.md`（同目录）。
- 坏点：`pkg/agent/loop.go:157/:397/:926`、`pkg/agent/advisor.go Chat()`、`pkg/api/drawchat/{dto.go:24,service.go:~240}`。
- 持久化模型：`internal/models/advisor.go`（AdvisorConversation/AdvisorMessage）；`GetConversation`(advisor.go:190-197) 已能按 created_at 读历史。
- slice-3 已加 `RunAdvisorChatWithContext`（engine.go:606）可挂历史入参。

## E. 纪律提醒（务必遵守）
- worktree subagent **绝不碰 docker / live stack**（固定 container_name + 相对 bind mount 会 wipe 主 DB）；只 type-check / `go build` / `go test`。
- 部署/验证由主控在主仓库：`cd deployments && docker compose build server frontend && docker compose up -d --no-deps server frontend`（postgres 等不动）。
- live 验证用 **`/frontend-verify` skill**（真实 endpoint，凭证走 shell 不落盘：`admin@codescalpel.local`）。puppeteer 注意：① 用 `page.mouse.click` 触发 onMouseDown 选项；② 底部 composer 需先 `scrollIntoView`；③ 同页多 composer 要按 textarea.resize-none 去重定位。
- commit 正文中文；footer `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`；`task:` 对应目录。
- 用户分支 `feat/complete-test-system`、`feat/ui-premium` 勿碰。

## F. 当前 git / 栈状态
- origin/main = `84a50eb0`，**已全部 push**；本任务目录（仅文档+spec，无代码）待 commit（本次 handoff 一并提交）。
- 无残留 agent worktree；live 栈 server/frontend healthy（含全部已 land 改动）。
