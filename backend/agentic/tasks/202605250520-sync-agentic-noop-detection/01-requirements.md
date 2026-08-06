# 需求分析（S 级摘要）

## 任务信息

- Task ID: 202605250520-sync-agentic-noop-detection
- 日期: 2026-05-25
- 任务级别: S（单文件改动 + 行为优化，无 schema 变更）

## 背景

`sync-agentic`（task 202605250459）做完 Phase 1+2 后，Subagent / Hook 部分写操作未做内容比对，每次跑都会重写目标文件（即使内容一致）。

- 影响：文件 mtime 变化、git status / fsnotify 噪音、日志冗余
- 不影响：正确性、git diff、跨工具行为

已在 `agentic/backlog.md` 第 10 项记录。

用户决定本轮顺手做掉。

## 目标

1. **写入幂等性**：Subagent / Hook / Codex config 重跑后**零写入**（内容不变时跳过 `path.write_text(...)`）
2. **修固定一个隐藏 bug**：测试 no-op 时发现 `.codex/config.toml` 因为 `[agents.*]` 与 `[hooks.*]` 段分别由两个独立函数 strip+rewrite 造成顺序 ping-pong（agents 前 hooks 后 ↔ hooks 前 agents 后），即使内容相同也每次写入

## 输出

- `.agents/skills/sync-agentic/sync.py` 改动：
  - 新增 `write_if_changed(path, content, label, dry_run, verbose)` 通用 helper
  - 重构 `write_md_yaml_agent` / canonical hooks JSON / Claude settings.json 写入走 helper
  - **重构 Codex config 写入**：拆为 `render_codex_agents_block()` + `render_codex_hooks_block()` + 新增 `commit_codex_config()`，main 函数收集 in-memory union 后一次性写
  - `sync_subagents` / `sync_hooks` 新增 `*_out` 参数把 union 上报给 main

## 验收

- VC1: 创建测试 agent + hook → 第 1 次 sync 写 N 处；第 2 次零写入；第 3 次零写入
- VC2: 还原（删测试资产）→ 跑 sync 应该全部"无资产"零写入
- VC3: `.codex/config.toml` 内段顺序稳定（agents 在前 hooks 在后，多次跑不翻转）
- VC4: 仍幂等 + 仍冲突 abort + dry-run 安全
