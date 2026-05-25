---
name: sync-agentic
description: 在 Claude Code / Codex / OpenCode / Antigravity 之间互相同步 skill / subagent / hook 资产取并集。canonical 源在 .agents/，sync 后投射到各工具私有路径（symlink 优先）。手动触发，幂等，冲突时 abort 不静默覆盖。当用户说"同步 skill" "sync agentic" "把所有 agent 工具同步一下" 时调用。
---

# sync-agentic

跨 5 个 dev-time agent 工具（Claude Code / Codex / OpenCode / Antigravity CLI / Antigravity IDE）
互相同步 dev-time skill / subagent / hook 资产，取并集后写回各工具私有路径。

## 设计

`.agents/` 是 vendor-neutral canonical 源：

- `.agents/skills/<name>/SKILL.md` — Codex / Antigravity 直读
- `.agents/agents/<name>.md` — subagent 中立 markdown 源
- `.agents/hooks/hooks.json` — hook 中立 JSON 源

Claude / OpenCode 通过 symlink 投射到各自私有路径：

- `.claude/skills/<name>` → `../../.agents/skills/<name>`
- `.opencode/skills/<name>` → 同上

Subagent 需要格式转换（markdown ↔ Codex TOML），sync 脚本自动处理。
Hook 同理（JSON ↔ Codex TOML），事件名 schema 跟 Claude `hooks.json` 完全一致。

## 用法

```bash
# 干跑（推荐先看一遍 plan）
python3 .agents/skills/sync-agentic/sync.py --dry-run

# 实际同步全部
python3 .agents/skills/sync-agentic/sync.py

# 单阶段
python3 .agents/skills/sync-agentic/sync.py --phase skills
python3 .agents/skills/sync-agentic/sync.py --phase subagents
python3 .agents/skills/sync-agentic/sync.py --phase hooks

# 详细 log
python3 .agents/skills/sync-agentic/sync.py --verbose
```

兜底 bash（Python 3.11+ 不可用时，只能同步 skill）：

```bash
bash .agents/skills/sync-agentic/sync.sh
```

## 各工具调用方式

| 工具 | 调用方式 |
| --- | --- |
| Claude Code | `/sync-agentic`（透过 `.claude/skills/sync-agentic` symlink） |
| Codex | `$sync-agentic`（Codex 原生读 `.agents/skills/`） |
| OpenCode | `/sync-agentic`（透过 `.opencode/skills/sync-agentic` symlink） |
| Antigravity CLI/IDE | 自动调度（Antigravity 直读 `.agents/skills/`） |

## 行为承诺

- **幂等**：重复跑结果一致
- **冲突 abort**：发现同名资产内容不一致时打印 plan 并退出码 1，不静默覆盖
- **dry-run 安全**：`--dry-run` 不写任何文件
- **symlink 用相对路径**：便于跨主机/容器迁移

## 范围（Phase 1+2）

- ✅ Skill（5 工具，3 路径）
- ✅ Subagent（Claude / OpenCode / Codex，markdown ↔ TOML）
- ✅ Hook（Claude / Codex，JSON ↔ TOML）
- ❌ Plugin（schema 跨工具不兼容，需要 LLM 介入，已写入 agentic/backlog.md）

## 依赖

- **Python 3.11+**（标准库 `tomllib`）
- 无额外依赖（YAML frontmatter / TOML 写回均用极简手工解析）
