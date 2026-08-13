# AGENTS.md

本文件是 Code Scalpel monorepo 的根级 Agent 路由入口。进入 `backend/` 或 `frontend/` 后，仍须继续读取当地更具体的 `AGENTS.md`、`CLAUDE.md` 与工程说明；若局部规则与本文件冲突，以更具体且符合当前用户指令的规则为准。

## Agent skills

### Issue tracker

Issue 与 PRD 统一存放在 `quboliu/code-scalpel` GitHub Issues。详见 [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)。

### Triage labels

使用已在远端建立的五个 canonical triage 标签：`needs-triage`、`needs-info`、`ready-for-agent`、`ready-for-human`、`wontfix`。详见 [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md)。

### Domain docs

本仓采用 multi-context 布局；从根 `CONTEXT-MAP.md` 进入共享、前端或后端 context。详见 [`docs/agents/domain.md`](docs/agents/domain.md)。
