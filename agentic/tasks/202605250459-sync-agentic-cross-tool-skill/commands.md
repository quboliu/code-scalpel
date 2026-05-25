# 命令与工具记录

## 文档信息

- Task ID: 202605250459-sync-agentic-cross-tool-skill
- 日期: 2026-05-25

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `WebFetch` Codex custom-prompts 文档 | 确认 Codex 项目级配置 | ✅ 发现 Codex skills 支持 `.agents/skills/` 项目级 |
| 2 | `WebFetch` Codex skills 文档 | 确认 skill 路径 + frontmatter schema | ✅ `.agents/skills/<n>/SKILL.md` |
| 3 | `WebFetch` Claude Code hooks | 25+ event 类型 + JSON schema | ✅ |
| 4 | `WebFetch` Claude Code subagents | `.claude/agents/<n>.md` md+YAML | ✅ |
| 5 | `WebFetch` OpenCode agents | `.opencode/agents/<n>.md` md+YAML | ✅ |
| 6 | `WebFetch` OpenClaw skills | `.agents/skills` 优先级链确认 | ✅ |
| 7 | `WebFetch` Codex config-reference | Codex hooks + agents TOML schema | ✅ event 名跟 Claude 一致 |
| 8 | `WebFetch` Antigravity docs/cli-using | hook/plugin/subagent | ❌ 主页无技术内容 |
| 9 | `mkdir -p .agents/{skills/sync-agentic,agents,hooks}` | canonical 桶结构 | ✅ |
| 10 | `Write .agents/skills/sync-agentic/SKILL.md` | skill 元信息 | ✅ |
| 11 | `Write .agents/skills/sync-agentic/sync.py` | 主脚本 (~480 行) | ✅ |
| 12 | `Write .agents/skills/sync-agentic/sync.sh` | bash 兜底 | ✅ |
| 13 | `chmod +x sync.py sync.sh` | 可执行权限 | ✅ |
| 14 | `python3 sync.py --dry-run --verbose` | 干跑验证 | ✅ |
| 15 | `python3 sync.py` 第 1 次 | 真同步，建立投射 symlink | ✅ 3 路径就位 |
| 16 | `python3 sync.py` 第 2-3 次 | 幂等性测试 | ✅ 输出一致 |
| 17 | 创建测试 agent + hook → sync | 端到端 schema 转换测试 | ✅ |
| 18 | 制造冲突 → sync 期望 abort | 冲突检测验证 | ✅ 退出码 1 |
| 19 | 修复 bug：subagent body 假冲突 | `agents_conflict` 改为可选 body 比对 | ✅ |
| 20 | 修复 bug：TOML section 正则切错 | 引入 `strip_toml_sections` line-based | ✅ |
| 21 | 清理测试 fixtures | 恢复干净状态 | ✅ |
| 22 | `Write agentic/conventions/sync-agentic.md` | 跨工具协作约定 | ✅ |
| 23 | `Edit agentic/backlog.md` | 加 Phase 3+ 推延项 4 条 | ✅ |
| 24 | `bash scripts/check-routes-drift.sh` | 路由漂移仍 0 | ✅ |
| 25 | `git add / commit / push` | 闭环 | _本步执行_ |
