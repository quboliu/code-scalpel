# sync-agentic：跨工具 dev-time 资产同步约定

## 是什么

把 dev-time skill / subagent / hook 资产在 5 个工具（Claude Code / Codex / OpenCode / Antigravity CLI / Antigravity IDE）之间互相同步取并集的工具。

主入口：`.agents/skills/sync-agentic/`，含 `SKILL.md` + `sync.py` + `sync.sh` 兜底。

## 何时使用

- 在任一工具中创建/修改了 skill / subagent / hook 之后
- 切换工具前希望资产同步
- pull 远端后想确保私有路径与 canonical 源一致
- 协作者新加入仓库 clone 完跑一次让 5 工具齐备

## 调用方式

| 工具 | 调用 |
| --- | --- |
| Claude Code | 输入 `/sync-agentic` |
| Codex | 输入 `$sync-agentic` |
| OpenCode | 输入 `/sync-agentic` |
| Antigravity CLI / IDE | Antigravity 调度（描述匹配自动触发）或 `/sync-agentic` |
| 命令行 | `python3 .agents/skills/sync-agentic/sync.py` |

## Canonical 源 + 投射映射

```text
.agents/skills/<name>/SKILL.md            ← Skill canonical（Codex / Antigravity 直读）
  → .claude/skills/<name>     (symlink)   ← Claude Code
  → .opencode/skills/<name>   (symlink)   ← OpenCode

.agents/agents/<name>.md                  ← Subagent canonical（markdown + YAML）
  → .claude/agents/<name>.md    (copy)
  → .opencode/agents/<name>.md  (copy)
  → .codex/config.toml [agents.<name>] 段 (转换写入)

.agents/hooks/hooks.json                  ← Hook canonical（JSON，schema 同 Claude）
  → .claude/settings.json "hooks" 段
  → .codex/config.toml [hooks.*] 段
```

OpenCode 没 hook 概念，跳过。Antigravity 走 plugin 体系，本期不处理。

## 行为承诺

- **幂等**：重复跑不会越同步越乱
- **冲突 abort**：发现同名资产语义不一致时打印 plan 并退出码 1，绝不静默覆盖
- **dry-run 安全**：`--dry-run` 不写任何文件
- **symlink 相对路径**：便于跨主机/容器迁移

## 冲突处理

冲突类型：
- Skill：同名目录，内容 hash 不同
- Subagent：同名 agent，语义指纹（description + model + tools + body）不同
- Hook：同 event + 同 matcher，但 handler 命令/类型不同

冲突时 sync abort，用户手动 resolve：
1. 决定哪一份为权威
2. 删除其他位置的同名资产
3. 重新跑 sync

## 推延项

- **Plugin 同步**：各工具 plugin schema 完全异构，需要 LLM 介入。见 `agentic/backlog.md`
- **pre-commit hook 自动跑 sync**：当前手动触发起步，未来加 hook 防漂移

## 已知限制

- Python 3.11+ 要求（依赖标准库 `tomllib`）；不满足时用 `sync.sh` 但只支持 skill
- Windows symlink：未测试，可能需要 admin/developer mode
- 不解析嵌套 YAML（frontmatter 只支持扁平 key: value 与 list）
