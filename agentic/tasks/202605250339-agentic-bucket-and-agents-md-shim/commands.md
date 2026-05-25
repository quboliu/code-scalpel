# 命令与工具记录

## 文档信息

- Task ID: 202605250339-agentic-bucket-and-agents-md-shim
- 日期: 2026-05-25

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `WebSearch Anthropic / OpenAI CLAUDE.md AGENTS.md best practice` | 查官方推荐 | ✅ 拿到 Anthropic / Codex 公开文档 |
| 2 | `du -b AGENTS.md CLAUDE.md && diff AGENTS.md CLAUDE.md` | 评估 symlink 安全性 | ✅ diff 43 行，CLAUDE.md 是 AGENTS.md 旧副本 |
| 3 | `head -30 GIT-WORKFLOW.md && ls docs/agents/` | 阶段 1/3 准备 | ✅ |
| 4 | `grep '^## ' AGENTS.md && wc -l AGENTS.md` | 瘦身规划 | ✅ 26 section / 538 行 |
| 5 | `rm -rf .tmp .next` （首次） | 阶段 0 | ❌ .tmp/go-build/ root-owned 删不了 |
| 6 | `mv .tmp ../.tmp-orphan && rm -rf .next` | 阶段 0 备用方案 | ✅ |
| 7 | `mkdir -p agentic/workflows && git mv GIT-WORKFLOW.md agentic/workflows/git.md && git mv TODO agentic/backlog.md` | 阶段 1 | ✅ |
| 8 | 写 `agentic/README.md` | 桶语义说明 | ✅ |
| 9 | `git commit stage 1` | `01d8d7a` | ✅ |
| 10 | `git mv tasks agentic/tasks` | 阶段 2 主操作 | ✅ 337 目录全迁 |
| 11 | 写 `agentic/tasks/README.md` | canonical path 说明 | ✅ |
| 12 | `grep -rlE 'tasks/<task-id>\|tasks/[0-9]' ...` | 找活文档 cross-ref | ✅ 4 个活文档 |
| 13 | `sed -i 's|tasks/|agentic/tasks/|g'` × 4 文件 | 批量更新引用 | ✅ CLAUDE.md/AGENTS.md/README.md/git.md 共 31 处 |
| 14 | `git commit stage 2` | tasks 迁入 commit | ✅ |
| 15 | `git mv docs/agents agentic/conventions` | 阶段 3 | ✅ |
| 16 | `sed -i 's|docs/agents/|agentic/conventions/|g'` × CLAUDE.md/AGENTS.md | 引用更新 | ✅ |
| 17 | `git commit stage 3` | conventions 迁入 commit | ✅ |
| 18 | 写 `docs/engineering/debugging.md` + `docs/engineering/docker.md` | 内容下放 | ✅ |
| 19 | 重写 `AGENTS.md`（9472 字节，瘦身 51%） | 阶段 4 主操作 | ✅ |
| 20 | `rm CLAUDE.md && ln -s AGENTS.md CLAUDE.md` | symlink | ✅ readlink 验证通过 |
| 21 | `git commit stage 4` | `0ac3b06` | ✅ |
| 22 | `bash scripts/check-routes-drift.sh` | 路由漂移 | ✅ 57 ↔ 57 mismatch 0 |
| 23 | `wc -c AGENTS.md` | 字节验收 | ✅ 9472 |
| 24 | 写 04/05/commands | 闭环 | ✅ |
| 25 | `git commit + push` | 阶段 5 | _本步执行中_ |
