# 方案设计

## 文档信息

- Task ID: 202605250339-agentic-bucket-and-agents-md-shim
- 日期: 2026-05-25

## 1. 终极目标布局

```text
仓库根/
├── README.md
├── AGENTS.md                          # ← 瘦身到 6-8K，唯一权威 agent 指令源
├── CLAUDE.md → AGENTS.md              # ← 软链接
├── THIRD_PARTY_NOTICES.md
├── Makefile / go.mod / go.sum / .* (技术配置)
│
├── cmd/ pkg/ internal/ proto/                # 后端
├── web/                                      # 前端
├── deployments/ scripts/ docs/ example/ tests/   # 周边
├── skills/                                   # 产品内置 skill（first-class）
│
├── .claude/  .codex/  .agents/  .antigravitycli/  .github/   # 工具原生路径
│
└── agentic/                                  # ← AI 协作档案桶
    ├── README.md
    ├── workflows/
    │   └── git.md                            # GIT-WORKFLOW + AGENTS Git 详细规则合并
    ├── tasks/
    │   ├── README.md                         # canonical path 与历史 cross-ref 说明
    │   ├── _archive/
    │   └── YYYYMMDDHHMM-*/
    ├── conventions/
    │   ├── domain.md                         # docs/agents/domain.md 迁入
    │   ├── issue-tracker.md
    │   └── triage-labels.md
    └── backlog.md                            # 原 TODO

docs/engineering/                             # AGENTS.md 长内容下放
├── docker.md                                 # Docker 资源约束
└── debugging.md                              # 调试纪律
```

## 2. 阶段细则

### 阶段 0：物理清理（无 git 变化）

```bash
rm -rf .tmp/ .next/
```

`.tmp/` 1.2G + `.next/` 顶层 trace 全部 gitignored，安全删。

### 阶段 1：建 agentic/ 桶 + 移 GIT-WORKFLOW + TODO

```bash
mkdir -p agentic/workflows
# 写 agentic/README.md：明示桶语义、与 skills/ 区别、与工具原生路径区别
git mv GIT-WORKFLOW.md agentic/workflows/git.md
git mv TODO agentic/backlog.md
git add tasks/202605250339-agentic-bucket-and-agents-md-shim/01-requirements.md \
        tasks/202605250339-agentic-bucket-and-agents-md-shim/02-current-state.md \
        tasks/202605250339-agentic-bucket-and-agents-md-shim/03-design.md
git commit -m "chore(repo): create agentic/ bucket + move git workflow + backlog (stage 1)"
```

`agentic/README.md` 内容要点：

- 这是什么：AI 协作档案桶，不是产品 runtime，不是工具自动发现路径
- 与 `skills/` 区别：`skills/` 是产品内置 skill，`agentic/` 是协作过程产物
- 与 `.claude/` 等区别：这里**不会**被 dev-time agent 自动扫描
- 内部结构说明

### 阶段 2：迁 tasks/ → agentic/tasks/

```bash
git mv tasks agentic/tasks
# 写 agentic/tasks/README.md：解释 canonical path / 历史叙述
```

活文档 cross-ref 更新清单（基于 grep）：

- `README.md`：tasks/ 引用 → agentic/tasks/
- `AGENTS.md`：10 处 `tasks/<task-id>/` 类引用 → `agentic/tasks/<task-id>/`
- `CLAUDE.md`：同上（但接下来会被 symlink 替换）
- `docs/perf/` / `docs/lessons/` / `docs/insights/` 等活文档：grep + 跟随
- `scripts/`：含路径引用的脚本

历史 task 文档（`agentic/tasks/202xxx/*.md`）正文中的旧 `tasks/<id>/` 引用**不改**。

### 阶段 3：迁 docs/agents/ → agentic/conventions/

```bash
mkdir -p agentic/conventions  # 实际 git mv 会自动建目录
git mv docs/agents agentic/conventions
# 更新 AGENTS.md / CLAUDE.md / README.md / agentic/README.md 中的 docs/agents/ 引用
```

### 阶段 4：AGENTS.md 瘦身 + CLAUDE.md symlink

```bash
mkdir -p docs/engineering

# 下放
# 4.1 把 AGENTS.md 中 "调试纪律" 段抽出 → docs/engineering/debugging.md
# 4.2 把 AGENTS.md 中 "Docker 资源约束" 段抽出 → docs/engineering/docker.md
# 4.3 把 AGENTS.md 中 "Git 提交与推送规则" 详细段合并进 agentic/workflows/git.md

# 瘦身后的 AGENTS.md 保留主干（约 6-8K）：
# - 目标
# - 适用范围
# - 关于 skills/ 目录的语义（保留）
# - 任务分级（概要）
# - 命名与目录约定
# - 强制工作流（仅 6 步标题 + 每步一句话指向 agentic/tasks/_template/）
# - 对话回复格式
# - Git 提交规则（一段总结 + 指向 agentic/workflows/git.md）
# - 异常流程（压缩为 3 条 bullet）
# - 文档归档（保留）
# - 命令记录（压缩为 1 段 + 指向模板）
# - 文档语言规则（保留）
# - 高风险改动（压缩，详细指向 agentic/workflows/git.md）
# - 调试纪律（一段 + 指向 docs/engineering/debugging.md）
# - Docker 资源约束（一段 + 指向 docs/engineering/docker.md）
# - 禁止事项（保留）
# - 优先级原则（保留）
# - Agent skills（指向 agentic/conventions/）

# CLAUDE.md → AGENTS.md symlink
rm CLAUDE.md
ln -s AGENTS.md CLAUDE.md
git add AGENTS.md CLAUDE.md docs/engineering/ agentic/workflows/git.md
git commit -m "docs: slim AGENTS.md, CLAUDE.md → symlink, offload to docs/engineering (stage 4)"
```

### 阶段 5：闭环

- 跑 `bash scripts/check-routes-drift.sh` → 0 mismatch
- grep 活文档无失效引用
- 写 04-verification.md / 05-delivery.md / commands.md
- 1 commit + push

## 3. AGENTS.md 瘦身原则

参照 OpenAI / Anthropic 关于 AGENTS.md / CLAUDE.md 的公开建议：

- **规则 + 工作流概要，不是 cheat sheet**（指向具体文档）
- **每段一句话能讲清楚**就不要 5 句
- **细节下放**到 `docs/engineering/` 或 `agentic/workflows/`
- **保留所有"硬约束"**（禁止事项、文档语言、skill 边界等不能省）

最终预期：~6-8K，远低于 32KiB Codex 上限。

## 4. 内链跟随策略

每阶段后跑：

```bash
grep -rnE 'tasks/<task-id>|docs/agents/|GIT-WORKFLOW\.md|^TODO\b' \
  --include='*.md' . | \
  grep -vE '(/agentic/tasks/|/docs/archive/|/scripts/legacy/)'
```

应该 0 hit。

## 5. 验证方案

详 04-verification.md。要求覆盖：

1. 路由漂移 0 mismatch
2. AGENTS.md `wc -c < 10000`（瘦身验收）
3. `readlink CLAUDE.md` → `AGENTS.md`
4. 顶层无 GIT-WORKFLOW.md / TODO / tasks 物理目录
5. 活文档 grep 无失效引用
6. codex 终审通过

## 6. 回滚

每阶段独立 commit，可单独 revert。阶段 4 涉及内容删减/搬迁，最容易出错——必要时
回滚后只重做该阶段。

## 7. 兼容性

- Claude Code 默认读 `CLAUDE.md` 根级 → symlink 之后会跟随到 `AGENTS.md`，**行为相同**
- Codex 默认读 `AGENTS.md` 根级 → 瘦身后 AGENTS.md 仍在根级
- `.claude/skills/` 等工具路径不动
- 路由漂移脚本依赖 `web/app/src/app/**` 和 `docs/access-pages.md` → 不动
- 历史 task 内部叙述里的 `tasks/<id>/` 旧引用 → 不动，保留语义但跟物理 path 失配（在 README 里说明）
