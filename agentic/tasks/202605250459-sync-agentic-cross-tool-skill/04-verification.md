# 部署与验证

## 文档信息

- Task ID: 202605250459-sync-agentic-cross-tool-skill
- 日期: 2026-05-25

## 1. 部署

仓库内新增 1 个 skill 目录 + 1 个 conventions 文档 + 3 个 dotdir 投射 symlink。无服务部署。

## 2. 静态校验

| 检查 | 结果 |
| --- | --- |
| `python3 --version` | Python 3.13.5（≥ 3.11 要求满足） |
| `python3 .agents/skills/sync-agentic/sync.py --dry-run` | ✅ plan 输出合理，无写入 |
| Skill symlink 验证：`readlink .claude/skills/sync-agentic` | ✅ `../../.agents/skills/sync-agentic` |
| 同 OpenCode：`readlink .opencode/skills/sync-agentic` | ✅ 同上 |
| Codex / Antigravity 直读 `.agents/skills/sync-agentic/SKILL.md` | ✅ 文件存在 |
| 路由漂移脚本 `bash scripts/check-routes-drift.sh` | ✅ 0 mismatch |

## 3. 端到端测试

### 3.1 测试矩阵

| 测试场景 | 步骤 | 期望 | 结果 |
| --- | --- | --- | --- |
| Skill symlink 投射 | 跑 `sync.py` 一次 | 3 处都能读到同一 SKILL.md | ✅ |
| Subagent 三向同步 | 在 `.claude/agents/test-agent.md` 创建 → 跑 sync | `.opencode/agents/test-agent.md` + `.agents/agents/test-agent.md` + `.codex/config.toml [agents.test-agent]` 出现 | ✅ |
| Hook 二向同步 | 在 `.claude/settings.json` 的 hooks 段加规则 → 跑 sync | `.agents/hooks/hooks.json` + `.codex/config.toml [[hooks.PreToolUse]]` 出现 | ✅ |
| 幂等性（重复跑） | 连跑 sync 3 次 | 输出每次一致，文件内容稳定 | ✅ |
| 冲突 abort | 在 `.opencode/agents/test-agent.md` 写不同 description 的同名 agent → 跑 sync | 退出码 1，打印冲突详情，不写任何文件 | ✅ |

### 3.2 关键修复

实施过程中发现并修复 2 个 bug：

1. **Subagent body 字段丢失导致幂等性破坏**：Codex TOML schema 无 body 字段，第二次同步读 Codex agent 时 body 为空，与 markdown 源比对触发假冲突。
   - 修复：`agents_conflict()` 函数在任一方 body 为空时不参与比对（视为"沿用对方"语义）
2. **TOML section 重写正则错误**：原 `re.sub(r"\n?\[hooks(\.[^\]]+)?\][^\[]*", "")` 在 DOTALL 模式遇到 `[[hooks.X]]` array of tables 时切错边界，生成乱码 TOML。
   - 修复：换成 `strip_toml_sections()` line-based 实现，按 section header 逐段筛除。

## 4. 验收逐条结果

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| VC1 | `sync.py --dry-run` 跑通 | ✅ |
| VC2 | 测试 skill 跑 sync 后 symlink 建立 | ✅ |
| VC3 | 测试 agent 三向同步成功 | ✅ |
| VC4 | 测试 hook 二向同步成功 | ✅ |
| VC5 | 连跑 2 次（实际跑 3 次）幂等 | ✅ |
| VC6 | 同名冲突 abort 不覆盖 | ✅ |
| VC7 | `agentic/backlog.md` 写入 Plugin + pre-commit 等推延项 | ✅ |
| VC8 | 路由漂移 0 mismatch | ✅ |

## 5. 已知遗留

1. **`sync.py` 写操作未做 no-op 检测**：每次跑都会重复"写: ..."日志虽然内容相同。 不影响正确性，写入 backlog 优化项。
2. **YAML frontmatter 解析仅支持扁平结构**：嵌套 dict/list 用例（如复杂 hook 配置）不能从 markdown body 提取。当前 5 工具 skill / subagent 文档场景未触发，未来出现再升级。
3. **Antigravity 端 hook / subagent 投射未做**：Antigravity 走 plugin 体系，schema 文档未稳定，写入 backlog。
4. **Windows symlink 未测试**：开发主流 Linux/Mac，发现问题再加 fallback。
