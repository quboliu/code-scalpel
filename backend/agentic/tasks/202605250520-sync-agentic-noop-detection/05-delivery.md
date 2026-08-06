# 交付总结（S 级摘要）

## 任务信息

- Task ID: 202605250520-sync-agentic-noop-detection
- 日期: 2026-05-25
- 任务级别: S

## 改了什么

为 sync-agentic 加上写入幂等性 + 修固定 Codex config TOML 段顺序：

| 改动 | 影响 |
| --- | --- |
| 新增 `write_if_changed()` helper | 通用 "内容未变则跳过写" 检测 |
| `write_md_yaml_agent` 走 helper | Markdown agent 文件不再无意义重写 |
| Canonical `hooks.json` + Claude `settings.json` 走 helper | JSON 文件不再无意义重写 |
| **重构 Codex config 写入**：`commit_codex_config()` 一次性写 | 消除 `[agents.*]` ↔ `[hooks.*]` 段顺序 ping-pong |
| `sync_subagents` / `sync_hooks` 新增 `*_out` 参数 | 把 in-memory union 上报给 main，由 main 收齐后统一 commit Codex config |

## 为什么这么改

之前发现两个真问题：

1. **写入不幂等**（已知）：subagent / hook 段每次跑都触发 `path.write_text()` 即使内容不变
2. **TOML 段顺序 ping-pong**（实测才发现）：`patch_codex_config` 和 `write_codex_hooks` 两个函数分别 strip + append 自己的段，第 1 次跑产生 `agents + hooks`，第 2 次 patch_codex_config 把 hooks 当 cleaned 部分前置，产生 `hooks + agents`，第 3 次又翻回来——**真正的 ping-pong**，永远不会幂等

## 验证（端到端）

```
=== 第 1 次（首次同步）===
[sync]   写: .claude/agents/test-agent.md
[sync]   写: .opencode/agents/test-agent.md
[sync]   写: .agents/agents/test-agent.md
[sync]   写: .agents/hooks/hooks.json
[sync]   写: .claude/settings.json (hooks 段)
[sync]   写: .codex/config.toml (agents + hooks)

=== 第 2 次（零写入）===
[sync] Subagent 同步完成：1 个 agent
[sync] Hook 同步完成：1 条规则
[sync] sync 完成 ✓

=== 第 3 次（零写入）===
[sync] Subagent 同步完成：1 个 agent
[sync] Hook 同步完成：1 条规则
[sync] sync 完成 ✓
```

| VC | 结果 |
| --- | --- |
| VC1: 第 2/3 次零写入 | ✅ |
| VC2: 无资产时零写入 | ✅ |
| VC3: codex/config.toml 段顺序稳定 | ✅（commit_codex_config 一次性写，固定 agents 前 hooks 后） |
| VC4: 仍幂等 + 仍冲突 abort + dry-run 安全 | ✅ |

## 已知遗留

无。

## 后续

- `agentic/backlog.md` 第 10 项可标记完成（本任务解决）
