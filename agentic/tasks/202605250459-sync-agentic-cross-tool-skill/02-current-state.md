# 现状分析

## 任务信息

- Task ID: 202605250459-sync-agentic-cross-tool-skill
- 日期: 2026-05-25

## 1. 5 工具 + 4 类资产路径与 schema（一手官方文档调研）

### 1.1 Skill

| 工具 | 路径 | 格式 | 必需 frontmatter |
| --- | --- | --- | --- |
| Claude Code | `.claude/skills/<n>/SKILL.md` | YAML frontmatter + markdown body | `name` (≤64 char) / `description` (≤1024 char) |
| Codex | `.agents/skills/<n>/SKILL.md` | YAML frontmatter + markdown body | `name` / `description` |
| OpenCode | `.opencode/skills/<n>/SKILL.md` | YAML frontmatter + markdown body | `name` / `description` |
| Antigravity CLI | `.agents/skills/<n>/SKILL.md` | YAML frontmatter + markdown body | `name` / `description` |
| Antigravity IDE | `.agents/skills/<n>/SKILL.md` | 同 CLI | 同 CLI |

**结论**：5 工具 + 3 路径，**schema 一致**。canonical 源 `.agents/skills/<n>/` 被 Codex/Antigravity 直读，只需投射到 Claude 和 OpenCode。

### 1.2 Subagent

| 工具 | 路径 | 格式 | Schema |
| --- | --- | --- | --- |
| Claude Code | `.claude/agents/<n>.md` | Markdown + YAML frontmatter | `description` (必)，`mode`、`model`、`tools`、`color` 等 |
| Codex | `.codex/config.toml` 的 `[agents.<n>]` 段 | TOML 段 | `config_file` / `description` / `max_threads` / `max_depth` |
| OpenCode | `.opencode/agents/<n>.md` | Markdown + YAML frontmatter | `description` (必)，`mode`、`model`、`temperature`、`permission`、`steps` 等 |
| Antigravity | 走 plugin 体系 | - | 不在 Phase 1 范围 |

**结论**：Claude 与 OpenCode 用相同结构（markdown + YAML），Codex 用 TOML 段。需要**双向 schema 转换**。

### 1.3 Hook

| 工具 | 路径 | 格式 | Schema |
| --- | --- | --- | --- |
| Claude Code | `.claude/settings.json` 的 `hooks` 段 | JSON | 25+ 事件（PreToolUse / PostToolUse / SessionStart / SubagentStart 等），5 种 handler（command/http/mcp_tool/prompt/agent） |
| Codex | `.codex/config.toml` 的 `[hooks]` 段 | TOML | "同 `hooks.json` schema"——**与 Claude event 名一致**：PreToolUse / PermissionRequest / PostToolUse / PreCompact / PostCompact / SessionStart / SubagentStart / SubagentStop / UserPromptSubmit / Stop |
| OpenCode | ❌ 无 hook 概念 | - | - |
| Antigravity | 走 plugin 体系 | - | 不在 Phase 2 范围 |

**结论**：**Claude ↔ Codex 高度兼容**（共享 hooks.json schema），只需 JSON ↔ TOML 格式转换。OpenCode 和 Antigravity 跳过。

### 1.4 Plugin（推延）

各工具 plugin schema 完全不同：
- Claude: 含 `hooks/hooks.json` 等
- OpenCode: `.opencode/plugins/` 独立结构
- Antigravity: 把 skill/hook/subagent 都打包为 plugin

**无法机械同步**，写入 backlog 留待 Phase 3+。

## 2. canonical 源结构设计

**结论**：本任务在 `.agents/` 下建立 3 个 canonical 子目录（按 OpenAI Open Agent Spec / OpenClaw 实践）：

```text
.agents/
├── skills/<name>/SKILL.md              # 现 Codex/Antigravity 直读
├── agents/<name>.md                    # markdown 中立源（兼 Claude / OpenCode 格式）
│                                       # sync 把它转为 Codex .codex/config.toml [agents.<n>]
└── hooks/hooks.json                    # JSON 中立源
                                        # sync 把它合并进 Claude .claude/settings.json
                                        # 转为 Codex .codex/config.toml [hooks]
```

## 3. 现有 5 个 dotdir 状态

| 目录 | 状态 |
| --- | --- |
| `.claude/` | `settings.json`（基本配置）+ `scheduled_tasks.lock`（运行时） |
| `.codex/` | 空 |
| `.opencode/` | 不存在（仓库根没有） |
| `.antigravitycli/` | 含 1 个软链到 `~/.gemini/config/projects/<uuid>.json`（Gemini CLI 时代残留，Antigravity 已不读此目录） |
| `.agents/` | 空 |

实施时 `.opencode/skills/` `.opencode/agents/` 等是 sync 脚本按需创建（不要求用户提前建好 OpenCode workspace）。

## 4. Schema 转换关键映射表

### 4.1 Subagent: Markdown frontmatter ↔ Codex TOML

| Canonical（markdown frontmatter） | Claude `.claude/agents/<n>.md` | OpenCode `.opencode/agents/<n>.md` | Codex `[agents.<n>]` |
| --- | --- | --- | --- |
| `description` | `description` | `description` | `description` |
| `model` | `model` | `model` | `config_file` 内的 model |
| `tools` | `tools` | `permission` | `config_file` 内的 tools |
| `temperature` | （Claude 未直接支持） | `temperature` | `config_file` 内的 temperature |
| body 内容（system prompt） | body | body | `config_file` 引用的 .md 文件 |

**注**：Codex `[agents.<n>]` 段是个**指针**，真正的 agent 定义在 `config_file` 指向的 .toml 里。sync 要为每个 agent 生成两份文件：一份 TOML 指针 + 一份外部定义。

### 4.2 Hook: JSON ↔ Codex TOML

Claude 的 `hooks` 字段是 JSON 对象，Codex 是 TOML `[hooks]` table。Python `json` ↔ `tomllib`（或 `tomli` for 3.10 以下）双向转换。

事件名完全一致：`PreToolUse`、`PostToolUse`、`SessionStart`、`SubagentStart`、`SubagentStop`、`UserPromptSubmit`、`Stop`、`PreCompact`、`PostCompact`、`PermissionRequest`。

不一致的字段（如 Claude 独有的 `mcp_tool` handler 类型）：sync 时 Codex 端打 warning 跳过。

## 5. 已知的实施陷阱

1. **Python 3.8 无 `tomllib`**：3.11 引入。要支持 3.8+ 必须用 `tomli` 三方库或自己写小 TOML 解析。
   - 替代：要么把最低版本提到 3.11+（2026 年合理），要么 sync.py 自带极简 TOML 解析（只处理 `[section]` 和 `key = value`）
   - 决策：**最低 Python 3.11**（标准 lib 自带 tomllib，写 TOML 用手工字符串拼接也 OK）
2. **YAML 标准库缺位**：Python 标准库无 YAML 解析。要么 PyYAML 依赖，要么手工解析"frontmatter 区块"（受限于扁平 key: value）。
   - 决策：**手工解析 YAML frontmatter**，只支持扁平结构（不嵌套）。这覆盖 95% skill / subagent 用例。复杂结构（如 hook 的嵌套）在 hook 路径只用 JSON ↔ TOML，不经过 YAML 路径。
3. **冲突检测**：用户可能在两个工具改了同名 skill 的不同字段。sync 必须用 mtime / content hash 比对，冲突时 abort。

## 6. Codex 文档关键引文

> "For repositories, Codex scans `.agents/skills` in every directory from your current working directory up to the repository root."
> （摘自 https://developers.openai.com/codex/skills）

> "hooks as a table for 'Lifecycle hooks configured inline in config.toml. Uses the same event schema as hooks.json'"
> "Supported hook events: PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, SessionStart, SubagentStart, SubagentStop, UserPromptSubmit, or Stop"
> （摘自 https://developers.openai.com/codex/config-reference）

> "agents.<name>.config_file: Path to TOML config layer for agent roles"
> "agents.max_threads: Maximum concurrent agent threads (default: 6)"
> "agents.max_depth: Maximum nesting depth (default: 1)"
