# 需求分析

## 任务信息

- Task ID: 202605250459-sync-agentic-cross-tool-skill
- 日期: 2026-05-25
- 任务级别: P（跨 5 个 dev-time agent 工具的基础设施 + 新增可执行脚本 + 影响所有 dev 协作流程）
- 用户决策：执行 "路 A Phase 1 + Phase 2"，Plugin 推延

## 需求背景

本项目用 Claude Code / Codex / OpenCode / Antigravity CLI / Antigravity IDE 5 个 dev-time agent 工具协作开发。希望同一份 skill / subagent / hook 资产能被所有工具识别，而不是在每个工具的私有路径手动复制 N 份。

用户洞察："第一个共享 skill 已经摆在面前——它就是同步机制本身"。我们要建一个 `/sync-agentic` slash command（项目内 zero-install），递归地把"互相同步资产取并集"做成可调用能力。

## 目标

### Phase 1（本次实施）：Skill + Subagent

- **Skill 同步**：5 工具间的 SKILL.md 资产取并集，统一以 `.agents/skills/<name>/` 为 canonical，Claude/OpenCode 私有路径用 symlink 投射
- **Subagent 同步**：3 工具间（Claude/OpenCode/Codex）的 agent 定义取并集，跨 Markdown ↔ TOML 格式做脚本转换

### Phase 2（本次实施）：Hook

- **Hook 同步**：Claude `.claude/settings.json` hooks 段 ↔ Codex `.codex/config.toml` [hooks] 段取并集；OpenCode 跳过（官方文档明确说没 hook 概念）；Antigravity 走 plugin 体系跳过

### 推延（写入 backlog）

- Plugin 类资产同步（各工具 plugin schema 完全不兼容，需要 LLM 重度介入）
- pre-commit hook 自动跑 sync（手动起步）

## 非目标

- 不动产品代码（cmd/pkg/internal/web）
- 不改 `skills/`（产品内置 skill，与 dev-time skill 独立命名空间）
- 不写复杂的 LLM 转换器；脚本能做的就脚本，schema 字段语义模糊时再人工介入
- 不要求 pre-commit 自动同步（用户手动触发）

## 输入

- 5 工具官方文档（已 fetch 完）：
  - Claude Code: skill / agent / hook schema
  - Codex: skill / agent (TOML) / hook (TOML) schema
  - OpenCode: skill / agent (markdown + YAML) schema
  - Antigravity CLI/IDE: 读 `.agents/skills/`
- 现有 5 个 dotdir 状态（.claude / .codex / .opencode / .antigravitycli / .agents）

## 输出

| 类型 | 路径 |
| --- | --- |
| Canonical skill | `.agents/skills/sync-agentic/SKILL.md`（含 frontmatter + 用法 + 调用 sync.py） |
| Canonical subagent | `.agents/agents/<name>.md`（vendor-neutral markdown+YAML 中间格式） |
| Canonical hook | `.agents/hooks/hooks.json`（vendor-neutral JSON） |
| 主脚本 | `.agents/skills/sync-agentic/sync.py`（Python 3.8+） |
| 兜底脚本 | `.agents/skills/sync-agentic/sync.sh`（bash，最小集功能） |
| Symlink 投射 | `.claude/skills/sync-agentic` `.opencode/skills/sync-agentic` → `.agents/skills/sync-agentic` |
| 文档 | `agentic/conventions/sync-agentic.md`（跨工具协作约定） |
| Backlog | `agentic/backlog.md` 加 Plugin 同步 + pre-commit hook 两条 TODO |
| Task 文档 | 本目录 01-05 + commands.md |

## 约束

- Python 脚本必须兼容 **Python 3.8+**（bookworm / alpine 自带最低版本）
- 不引入额外 Python 依赖（用标准库 `tomllib`/`tomli` `yaml`<- 自己解析 / `json` / `pathlib`）
- 实际上 yaml 不在标准库，要么用 `tomllib` 类似的"标准库 yaml"，要么自己实现简单 yaml 解析（只处理 frontmatter）
- bash 兜底脚本不要求 schema 转换，只做"symlink + 同步显而易见的格式"（同结构 skill 文件夹）
- 所有 sync 操作必须 **幂等**：重复跑结果一致，不会越同步越乱
- 必须 **dry-run** 模式：`sync.py --dry-run` 只报告将要做什么不实际做
- symlink 必须用**相对路径**（便于跨主机/容器迁移）
- 不破坏现有内容：sync 遇到冲突（同名但内容不同）必须**报告并 abort**，不静默覆盖

## 风险

1. **Python 标准库无 YAML**：必须自己写小型 YAML frontmatter 解析（只处理 `key: value` 一层），不依赖 PyYAML
2. **Markdown ↔ TOML 字段映射歧义**：Claude `tools: [Read, Edit]` 转 Codex TOML 怎么对应？方案：先穷举已知字段对应表（hardcode），未知字段保留原样到 metadata，运行时打 warning
3. **冲突检测**：用户在 Claude 写了个 skill 又在 OpenCode 改了同名 skill，sync 该选谁？方案：dry-run 列出冲突让用户 resolve，不自动 merge
4. **Windows symlink**：Windows 用户无法用 POSIX symlink；Phase 1 不强求 Windows（dev 主流 Linux/Mac），bash 脚本里只警告不报错
5. **Codex TOML 写回**：Codex 的 `.codex/config.toml` 可能含用户的其他配置；sync 必须只动 `[agents.*]` `[hooks]` 段，不破坏其他段

## 验收

- VC1: `python3 .agents/skills/sync-agentic/sync.py --dry-run` 能跑通且报告合理 plan
- VC2: 在 `.claude/skills/test-skill/SKILL.md` 创建一个测试 skill，跑 sync 后 `.agents/skills/test-skill/` 出现（symlink 已建立）
- VC3: 在 `.opencode/agents/test-agent.md` 创建测试 agent，跑 sync 后 Claude / Codex 对应位置出现（schema 已转换）
- VC4: 在 `.claude/settings.json` hooks 段加一条，跑 sync 后 Codex `.codex/config.toml` `[hooks]` 段同步出现
- VC5: 重复跑 sync 2 次结果相同（幂等性）
- VC6: 同名冲突时 sync abort 并报告（不静默覆盖）
- VC7: agentic/backlog.md 已写入 Plugin TODO 和 pre-commit hook TODO
- VC8: 路由漂移仍 0 mismatch
