# 现状分析

## 任务信息

- Task ID: 202605250339-agentic-bucket-and-agents-md-shim
- 日期: 2026-05-25

## 1. 顶层污染源

| 项 | 性质 | 处置 |
| --- | --- | --- |
| `.tmp/` 1.2G | gitignored 临时数据（chrome profiles / go-build cache） | **阶段 0** 物理删 |
| `.next/` 顶层 trace | gitignored Next.js 生成物 | **阶段 0** 物理删 |
| `tasks/` 45M / 337 目录 / 274 cross-ref | 协作过程产物 | **阶段 2** 迁入 `agentic/tasks/` |
| `GIT-WORKFLOW.md` 37K | git 操作手册 | **阶段 1** 移到 `agentic/workflows/git.md` |
| `TODO` 1K | 内部待办 | **阶段 1** 改名 `agentic/backlog.md` |
| `docs/agents/*` 3 文件 | agent 协作约定（issue tracker / triage / domain） | **阶段 3** 迁入 `agentic/conventions/` |

## 2. AGENTS.md / CLAUDE.md 状态

```text
AGENTS.md  19316 字节 / 538 行 / 26 个 ## section
CLAUDE.md  18635 字节 (旧副本，diff 仅 43 行)
```

CLAUDE.md 落后于 AGENTS.md 14 行——AGENTS.md 已添加 worktree 约束段，CLAUDE.md 未跟。
违反 single source of truth。

### AGENTS.md 各 section 字节占比（粗估）

| Section | 行号 | 估算字节 | 处置 |
| --- | --- | --- | --- |
| 目标 + 适用范围 | 1-25 | 1K | 保留主干 |
| 关于 skills/ 目录的语义 | 27-39 | 1K | 保留 |
| 任务分级 + 命名与目录约定 + 强制工作流 | 41-127 | 3K | 压缩到 1.5K |
| 第一至六步详细要求 | 128-233 | 4K | 压缩到 1K（指向 template + agentic/workflows/） |
| 对话回复格式 | 235-249 | 0.5K | 保留 |
| Git 提交与推送规则 | 250-306 | 3K | **下放**到 `agentic/workflows/git.md` |
| 异常流程 / 文档归档 / 命令记录 | 307-374 | 2K | 压缩到 0.5K |
| 文档语言规则 | 375-382 | 0.3K | 保留 |
| 高风险改动 | 383-402 | 1K | 压缩到 0.3K |
| 调试纪律 | 403-439 | 2.5K | **下放**到 `docs/engineering/debugging.md` |
| Docker 资源约束 | 440-496 | 3.5K | **下放**到 `docs/engineering/docker.md` |
| 禁止事项 + 优先级原则 | 497-524 | 0.8K | 保留 |
| Agent skills 索引 | 526-538 | 0.4K | 保留并指向 `agentic/conventions/` |

预期瘦身后：~6-7K AGENTS.md 主干 + 三份下放细节文档。

## 3. cross-ref 影响盘点

### 3.1 `tasks/<id>/` 引用分布

| 范围 | 数量 | 处置 |
| --- | --- | --- |
| 历史 task 内部正文（`tasks/202xxx/*.md`） | 274 | **不改**（保留历史叙述） |
| AGENTS.md / CLAUDE.md 模板引用 | 10 | 阶段 2 改为 `agentic/tasks/<id>/` |
| README.md | 1 | 阶段 2 改 |
| docs/ 下活文档（如 docs/perf/）| 极少 | 阶段 2 同步 |

### 3.2 `docs/agents/` 引用

```bash
grep -rn 'docs/agents/' --include='*.md' . | grep -vE '(tasks/|docs/archive/|scripts/legacy)' 
```

需要阶段 3 grep 后跟随更新。

## 4. 工具约定不动项

| 路径 | 工具 |
| --- | --- |
| `.claude/` | Claude Code |
| `.codex/` | Codex |
| `.antigravitycli/` | antigravity/Gemini |
| `.agents/` | 通用 agent vendor-neutral |
| `.github/` | GitHub Actions / Copilot |
| `AGENTS.md` 根 | Codex / Cursor 等 |
| `CLAUDE.md` 根（即将变 symlink） | Claude Code |

## 5. codex 复审通过的关键决策

1. ✅ 不建 `agentic/skills/ hooks/ plugins/` 空占位
2. ✅ 不全量改历史 task 文档正文，只改活文档
3. ✅ 不留根级 `tasks` symlink
4. ✅ `GIT-WORKFLOW.md` 去 `agentic/workflows/` 而非 `docs/engineering/`（用户指定）
5. ✅ `docs/agents/*` 迁入 `agentic/conventions/`（用户指定）
6. ✅ AGENTS.md 瘦身 + CLAUDE.md → symlink（用户指定，符合 OpenAI / Anthropic 推荐）

## 6. 证据来源

- 顶层 `du -sh */` + `ls -la .*`
- AGENTS.md / CLAUDE.md `diff` + `wc -l`
- `find docs/agents -type f`
- 上一轮 codex 复审报告（task `b3rt91x3m`）
