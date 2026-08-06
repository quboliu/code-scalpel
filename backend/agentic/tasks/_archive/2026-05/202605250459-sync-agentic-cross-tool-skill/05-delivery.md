# 交付总结与闭环

## 文档信息

- Task ID: 202605250459-sync-agentic-cross-tool-skill
- 日期: 2026-05-25
- 任务级别: P
- 关联调研: WebFetch Claude Code / Codex / OpenCode / Antigravity / OpenClaw 各家官方文档

## 变更说明

### 改了什么

把"在 5 个 dev-time agent 工具之间互相同步 skill / subagent / hook 资产取并集"做成一个项目内 slash command `/sync-agentic`。

第一个共享 skill 就是同步机制本身——递归地示范了"`.agents/` 单源 + 多工具投射"模式怎么落地。

### 改动的文件

| 类型 | 路径 | 说明 |
| --- | --- | --- |
| 新建 canonical 桶 | `.agents/skills/` `.agents/agents/` `.agents/hooks/` | vendor-neutral 资产源 |
| 新建 skill | `.agents/skills/sync-agentic/SKILL.md` | frontmatter (name+description) + 用法 |
| 新建主脚本 | `.agents/skills/sync-agentic/sync.py` | Python 3.11+，~480 行，含 YAML frontmatter / TOML / JSON 三向解析与回写 |
| 新建兜底脚本 | `.agents/skills/sync-agentic/sync.sh` | bash，仅 skill symlink 同步，Python 缺位 fallback |
| 新建投射 symlink | `.claude/skills/sync-agentic` → `../../.agents/skills/sync-agentic` | Claude Code 入口 |
| 新建投射 symlink | `.opencode/skills/sync-agentic` → 同上 | OpenCode 入口 |
| 新建文档 | `agentic/conventions/sync-agentic.md` | 跨工具协作约定 |
| 更新 | `agentic/backlog.md` | 新增 Phase 3+ 推延项 4 条 |
| 任务文档 | `agentic/tasks/202605250459-.../{01..05}.md + commands.md` | 全套 P 级 |

### 关键设计

1. **Canonical 源**：`.agents/` 下 3 个子目录承载 vendor-neutral 资产
2. **5 工具 3 路径**：Codex/Antigravity CLI/Antigravity IDE 三家直读 `.agents/skills/`；Claude/OpenCode 用 symlink 投射
3. **Subagent 跨格式**：Claude/OpenCode markdown + YAML ↔ Codex TOML，Python 脚本完成 schema 转换
4. **Hook 跨格式**：Claude `settings.json` 的 hooks JSON 段 ↔ Codex `config.toml` 的 `[hooks.*]` TOML，event 名 schema 完全一致只需格式转换
5. **冲突 abort**：发现同名资产语义不一致时打印 plan 并退出码 1，不静默覆盖
6. **幂等性**：连续跑 N 次结果一致（已测 3 次）
7. **零依赖**：Python 仅用标准库（`tomllib` 3.11+，`json`，`pathlib`），不引入 PyYAML 等

### 协作说明

- 调研 4 个 dev-time agent 工具的官方文档（含 Codex/Claude/OpenCode 各家 skill/agent/hook spec）
- 用户复审后否决了 Plugin 类同步（schema 跨工具异构，推延 Phase 3）
- 实施过程发现并修复 2 个 bug（subagent body 假冲突 + TOML section 正则切割错）

## 闭环验收

### 验收逐条结果（详 04-verification.md）

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| VC1 | `sync.py --dry-run` 跑通 | ✅ |
| VC2 | Skill 三路径投射 | ✅ |
| VC3 | Subagent 三向同步 | ✅ |
| VC4 | Hook 二向同步 | ✅ |
| VC5 | 幂等性（3 次跑） | ✅ |
| VC6 | 冲突 abort | ✅ |
| VC7 | Backlog 推延项 | ✅ |
| VC8 | 路由漂移 0 mismatch | ✅ |

### 各工具调用入口

| 工具 | 调用 |
| --- | --- |
| Claude Code | `/sync-agentic`（透过 symlink） |
| Codex | `$sync-agentic`（原生读 `.agents/skills/`） |
| OpenCode | `/sync-agentic`（透过 symlink） |
| Antigravity CLI / IDE | Antigravity 自动调度，或 `/sync-agentic` |
| 命令行兜底 | `python3 .agents/skills/sync-agentic/sync.py` 或 `bash .agents/skills/sync-agentic/sync.sh` |

### 已知遗留

详见 04-verification.md "已知遗留" 节。要点：

1. Antigravity hook/subagent 投射未做（schema 文档不稳定，写入 backlog）
2. `sync.py` 写操作无 no-op 检测（日志冗余但不影响正确性）
3. YAML frontmatter 仅支持扁平结构
4. Windows symlink 未测试

### 上线建议 / 是否可发布

可发布。直接 push main。

新协作者 clone 仓库后立即可用 `/sync-agentic`（5 工具）—— zero install。

### 后续待办

均在 `agentic/backlog.md` 已列：
- Plugin 同步（Phase 3，需 LLM 介入）
- sync-agentic pre-commit hook（防漂移）
- write 操作 no-op 检测（性能优化）
- Antigravity plugin 体系跟进
