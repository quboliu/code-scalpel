# 方案设计

## 文档信息

- Task ID: 202605250459-sync-agentic-cross-tool-skill
- 日期: 2026-05-25

## 1. 设计目标

让 `/sync-agentic`（或 `$sync-agentic` 视工具而定）在 5 工具中任意一个被触发，都执行同样的"跨工具资产取并集 → 写回各路径"操作。

设计原则：
1. **canonical 单源**：所有共享资产在 `.agents/` 下有唯一权威副本
2. **零安装**：`/sync-agentic` 跟仓库走，clone 即用（3 工具天然，2 工具靠 symlink）
3. **幂等**：重跑结果一致
4. **保守**：冲突时 abort，不静默覆盖
5. **可降级**：Python 优先，bash 兜底（精简功能）

## 2. 整体架构

```text
仓库根/
├── .agents/                                          ← canonical 源
│   ├── skills/
│   │   └── sync-agentic/
│   │       ├── SKILL.md                              ← skill 元信息 + 用法
│   │       ├── sync.py                               ← Python 主脚本
│   │       └── sync.sh                               ← bash 兜底
│   ├── agents/                                       ← canonical subagent 源（markdown）
│   └── hooks/
│       └── hooks.json                                ← canonical hook 源（JSON）
│
├── .claude/skills/sync-agentic → ../../.agents/skills/sync-agentic   ← symlink
├── .opencode/skills/sync-agentic → ../../.agents/skills/sync-agentic ← symlink
├── .claude/agents/<n>.md                             ← 由 sync 生成/同步
├── .opencode/agents/<n>.md                           ← 由 sync 生成/同步
├── .codex/config.toml                                ← 由 sync 写入 [agents.*] [hooks] 段
└── .claude/settings.json                             ← 由 sync 合并 hooks 段
```

## 3. sync-agentic SKILL.md 主体

```yaml
---
name: sync-agentic
description: 在 Claude Code / Codex / OpenCode / Antigravity 之间互相同步 skill / subagent / hook 资产取并集；canonical 源在 .agents/，自动投射到各工具私有路径。手动触发，幂等，冲突时 abort 而不覆盖。
---

# /sync-agentic

跑这个 skill 把 .claude/skills .opencode/skills .agents/skills 三处合并到 canonical 源
.agents/skills/，再投射 symlink 回 Claude/OpenCode 私有路径。subagent 与 hook 同理。

## 用法

直接执行：python3 .agents/skills/sync-agentic/sync.py [--dry-run] [--phase skills|subagents|hooks|all]

## 详细行为见 .agents/skills/sync-agentic/sync.py 头部 docstring
```

## 4. sync.py 关键算法

### 4.1 整体流程

```text
1. 解析 CLI：--dry-run / --phase / --verbose
2. for each phase in (skills, subagents, hooks if phase in scope):
   a. 扫描所有源路径
   b. 构建并集（带 mtime + content hash）
   c. 检测冲突（同名但内容/字段不一致）
   d. 若冲突：print plan + abort
   e. 若 dry-run：print plan + return
   f. 否则：执行 write / symlink / format-convert
3. 完成：print 同步统计（新增 N skill / 更新 M / 警告 K）
```

### 4.2 Skill 同步算法

```text
sources = [".claude/skills/", ".opencode/skills/", ".agents/skills/"]
union = {}
for src in sources:
  for skill_dir in src:
    name = skill_dir.name
    if name not in union:
      union[name] = skill_dir
    else:
      if content_hash(union[name]) != content_hash(skill_dir):
        conflicts.append((name, union[name], skill_dir))
        
if conflicts:
  abort()
  
# 写回
for name, source_dir in union.items():
  canonical = .agents/skills/<name>/
  if canonical != source_dir:
    # 复制到 canonical（首次）
    copy_tree(source_dir, canonical)
  # 投射 symlink
  for tool in ("claude", "opencode"):
    target = f".{tool}/skills/<name>"
    if not target.is_symlink():
      target.symlink_to(relative_to_canonical)
```

### 4.3 Subagent 同步算法

```text
sources = [
  (".claude/agents/", "claude_md"),    # markdown + YAML
  (".opencode/agents/", "opencode_md"), # markdown + YAML
  (".codex/config.toml", "codex_toml")  # TOML [agents.*]
]
union = {}  # name -> CanonicalAgent (intermediate representation)

for src, format in sources:
  for agent_file in src:
    canonical_agent = parse(agent_file, format)  # → 通用 dataclass
    if name not in union:
      union[name] = canonical_agent
    else:
      diff = compare(union[name], canonical_agent)
      if diff.semantic_mismatch:
        conflicts.append(...)

# 写回
for name, agent in union.items():
  write_canonical(.agents/agents/<name>.md, agent, "md_yaml")
  write_to_claude(.claude/agents/<name>.md, agent)
  write_to_opencode(.opencode/agents/<name>.md, agent)
  patch_codex_toml(.codex/config.toml, name, agent)  # 只动 [agents.<name>] 段
```

### 4.4 Hook 同步算法

```text
sources = [
  (".claude/settings.json[hooks]", "claude_json"),
  (".codex/config.toml[hooks]", "codex_toml")
]
# OpenCode 跳过，无 hook
# Antigravity 跳过，走 plugin

union = merge_hooks(sources)  # 按 event-name + matcher 合并

# 冲突：同 event + 同 matcher 但 command 不同 → abort

# 写回
write_canonical(.agents/hooks/hooks.json, union)
patch_claude_settings(.claude/settings.json, union)
patch_codex_config(.codex/config.toml, union)
```

## 5. 冲突检测策略

| 资产 | 冲突定义 |
| --- | --- |
| Skill | 同 name，但 SKILL.md / 子文件内容 hash 不同 |
| Subagent | 同 name，但语义字段（description / model / tools 排序无关）不同 |
| Hook | 同 event + 同 matcher，但 handler 命令/类型不同 |

冲突时 sync.py 行为：
1. 打印 plan + 冲突详情
2. 退出码 1
3. 不写任何文件（包括 dry-run 之外的）

用户 resolve 方式：
- 手动选择一份作为权威，删除其他位置的同名资产
- 重新跑 sync

## 6. Python 兼容性策略

- **最低版本：Python 3.11**（标准 `tomllib`；解析 `.codex/config.toml`）
- 写 TOML：手工字符串拼接（无标准库 dumps，只动我们管的段，不需要全文件 rewrite）
- 写 YAML frontmatter：手工字符串拼接
- 解析 YAML frontmatter：手工正则 + 简单 key-value（不支持嵌套）
- 解析 markdown：分割 `---` frontmatter 与 body
- JSON：标准库 `json`

## 7. sync.sh 兜底（极简版）

只做：
1. Skill 同步（最简单——`.agents/skills/<n>/` 直接 symlink 到 `.claude/skills/.opencode/skills/`）
2. 不做 subagent / hook（格式转换 bash 写不动）
3. 用户没装 Python 3.11+ 时给清楚错误信息引导

## 8. 变更点清单

| 类型 | 路径 | 操作 |
| --- | --- | --- |
| 新建 | `.agents/skills/sync-agentic/SKILL.md` | canonical skill 元信息 |
| 新建 | `.agents/skills/sync-agentic/sync.py` | 主脚本，Python 3.11+ |
| 新建 | `.agents/skills/sync-agentic/sync.sh` | bash 兜底 |
| 新建 | `.agents/agents/` 空目录（gitkeep）| 接收未来 subagent canonical |
| 新建 | `.agents/hooks/` 空目录（gitkeep）| 接收未来 hook canonical |
| 新建 | `.claude/skills/sync-agentic` → `../../.agents/skills/sync-agentic` | 投射 symlink |
| 新建 | `.opencode/` `.opencode/skills/` `.opencode/skills/sync-agentic` → 同上 | 投射 symlink + 准备 OpenCode workspace |
| 新建 | `agentic/conventions/sync-agentic.md` | 跨工具协作约定 |
| 更新 | `agentic/backlog.md` | 加 Plugin 同步 + pre-commit hook TODO |

## 9. 验证方案

详 04-verification.md。要点：
- `python3 .agents/skills/sync-agentic/sync.py --dry-run` 干跑
- 测试 skill / agent / hook 各创建一例后 sync，看是否正确传播
- 重复跑 2 次确认幂等
- 路由漂移仍 0 mismatch

## 10. 回滚

每阶段独立 commit。任何阶段出问题单独 revert。新增的 `.agents/skills/sync-agentic/` 整个目录 revert 即可消失，不影响产品代码。
