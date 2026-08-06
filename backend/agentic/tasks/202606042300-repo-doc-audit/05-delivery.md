# 交付总结：全仓库文档大排查（修正 + 归档）

## 任务目标

对整个仓库的文档做一次排查：该修正的修正（与代码漂移），该归档的归档（过时/一次性记录）。结论全部基于源码核对。

## 方法

派 3 个并行 Explore agent 分别审计：① access-pages.md vs 实际路由/端口；② cli.md + README CLI 段 vs `cmd/cli`；③ CONTEXT.md + docs/engineering + guides + architecture 漂移 & 归档候选。**对每条 finding 用 grep/read 独立复核后才动手**（不盲信 agent）。

## 已修正（验证后）

| 文档 | 漂移 | 修正 |
| --- | --- | --- |
| README.md | 「21 个 compose 服务」 | → 24（实测 services 段 24 个；codex 之前误判 26 把 networks 当 service） |
| README.md | `DRAW_AI_*` env（代码中不存在） | → 真实 `GENERATION_*`/`DEEPSEEK_*`/`PROVIDER_*`/`CUSTOM_LLM_*`/`EMBEDDING_*` |
| README.md | Tasks 子路由 `/active`/`/jobs`/`/generation`/`/profile-cards`（不存在） | → `/all`、`/agent`、`/services` |
| docs/access-pages.md | 同上 4 个幻影 `/tasks/*` 标 alive | → 实为 `/tasks`、`/tasks/all`、`/tasks/agent`、`/tasks/services` |
| docs/access-pages.md | 漏列 `/market`、`/studio` | → 已补 |
| docs/cli.md | 漏 `--source-url`(git_url)、`--poll-interval`、`--max-nodes` 等 flag | → 已补（flag 在 `cmd/cli/platform.go` 实测存在） |

## 已归档（0 外部引用 / 仅注释引用，git mv → docs/archive/snapshots-2026h1/）

- docs/engineering/v1.1-sprint-backlog.md（v1.1 已闭环的 nit 快照；nightly.sh 注释引用已同步更新）
- docs/insights/agent-next-steps-handoff.md
- docs/insights/project-roadmap-202603.md
- docs/insights/session-2026-03-16-graph-redesign.md

## 经复核否决的 agent 建议（不盲信的体现）

- **CONTEXT.md PlateEditor 段**：agent 报「已过时，PlateEditor 实际在用」——**复核为误判**。CONTEXT 特指 `components/doc-collection/PlateEditor.tsx`，实测它 **import 计数 = 0**（无人用）；agent 查到的是 Space 模块自己直接用 `@udecode/plate-core`（另一回事）。CONTEXT 断言仍成立，**不改**。
- `agent-architecture-refactor.md`（5 处引用）、`go-graph-schema-design.md`（2 处引用）：有 inbound 引用，**不归档**（避免断链）。

## 未决：task 目录归档（需用户拍板）

`agentic/tasks/` 现有 492 目录（>200 触发线），但**全部在 2026-03~06，无一超过 6 个月**——按 CLAUDE.md「归档 6 个月前已闭环任务」政策，当前**无候选**。是否收紧 cutoff 待用户决定。

## 闭环

living docs 漂移已修；4 份过时文档已归档；task 归档因政策无候选、已上报用户。
</content>
