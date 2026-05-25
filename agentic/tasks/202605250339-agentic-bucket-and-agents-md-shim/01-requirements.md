# 需求分析

## 任务信息

- Task ID: 202605250339-agentic-bucket-and-agents-md-shim
- 日期: 2026-05-25
- 任务级别: P（结构性变更 + 影响所有 dev-time agent 工具的根级配置）
- 用户决策依据: 上一轮 codex 复审定稿后的方案

## 需求背景

v1 阶段性结束后扫描发现：

- 顶层"AI 协作过程产物"（`tasks/` 45M / `GIT-WORKFLOW.md` / `TODO`）与产品代码混放
- `.tmp/` 1.2G 顶层临时数据残留（gitignored）+ `.next/` 顶层 trace
- `docs/agents/*` 是 agent 协作约定，与 `agentic/` 语义重叠
- `AGENTS.md` / `CLAUDE.md` 各 ~18-19K，接近 Codex 32KiB 文档聚合上限
- `CLAUDE.md` 是 `AGENTS.md` 的旧副本，diff 仅 43 行，违反 single source of truth

## 目标

1. 把"AI 协作过程产物"全部收纳到顶层 `agentic/` 桶
2. AGENTS.md 瘦身到 ~6-8K，长内容下放到 `docs/engineering/` 与 `agentic/workflows/`
3. CLAUDE.md → AGENTS.md 软链接，单一来源
4. 物理清理 .tmp / .next 残留

## 非目标

- 不改 `cmd/` `pkg/` `internal/` `proto/` `web/` 等产品代码
- 不动 `skills/`（产品内置 skill，已澄清）
- 不动 `.claude/` `.codex/` `.antigravitycli/` `.agents/` `.github/` 工具原生路径
- 不批量改写历史 task 文档正文（保留"当时现状描述"的真实性）
- 不建 `agentic/skills/` `hooks/` `plugins/` 空占位（codex 反对，制造第三个 skills 命名空间）
- 不留根级 `tasks` symlink 兼容

## 输入

- 顶层 inventory（22 → 13 → 即将变为 ~10）
- AGENTS.md / CLAUDE.md / 三方 docs/agents 现状
- codex 复审定稿（前一轮 task `b3rt91x3m` 输出）

## 输出

### 新增

- `agentic/`（一级桶）
  - `agentic/README.md`（解释桶语义、与 `skills/` 区别）
  - `agentic/workflows/git.md`（GIT-WORKFLOW + AGENTS.md 下放的 Git 详细规则）
  - `agentic/tasks/`（整 tasks 迁入）
    - `agentic/tasks/README.md`（说明 canonical path / 历史叙述语义）
  - `agentic/conventions/`（docs/agents 迁入）
  - `agentic/backlog.md`（TODO 改名迁入）
- `docs/engineering/`（接收 AGENTS.md 下放的工程纪律）
  - `docs/engineering/docker.md`（Docker 资源约束）
  - `docs/engineering/debugging.md`（调试纪律）

### 改写

- `AGENTS.md` 瘦身到 ~6-8K，保留主干 + 链接到下放细节
- `CLAUDE.md` → `AGENTS.md` 软链接（rm 旧文件，重建 symlink）
- `README.md` 内链跟随更新（`tasks/` → `agentic/tasks/`、`docs/agents/` → `agentic/conventions/`）
- `docs/` 内任何活文档的相关引用跟随

### 删除

- 物理目录：`.tmp/`（1.2G，gitignored）、`.next/`（顶层 trace，gitignored）

## 约束

- 用 `git mv` 保留所有迁移文件的历史
- 每阶段独立 commit，可单独 revert
- 路由漂移脚本（`scripts/check-routes-drift.sh`）必须仍 0 mismatch
- 活文档（README / AGENTS / CLAUDE 软链后 / docs/ 下未归档项）不留过时引用
- AGENTS.md 软链 + 瘦身后，仍能满足：
  - Codex 默认读到完整流程纪律
  - Claude Code 通过软链跟到同一份
  - 字符数远低于 32KiB

## 风险

- **历史 task 文档内部 274+ 处 `tasks/<id>/` 旧引用**：不改（codex 拍板），但需要在 `agentic/tasks/README.md` 明确说明
- AGENTS.md 瘦身可能漏掉某些 agent 仍依赖的规则段 → 阶段 4 完成后跑一次 codex 终审
- CLAUDE.md 软链在 Windows / 部分 git client 上可能行为不一致 → 项目主要在 Linux/Mac 下开发，可接受

## 验收

- VC1: 顶层目录数 ≤ 13（清理 .tmp/.next 后），且**新增 `agentic/`**作为协作桶
- VC2: `ls -1` 顶层无 `GIT-WORKFLOW.md` `TODO` `tasks/` `docs/agents`（已全部迁入 agentic/ 或 docs/engineering/）
- VC3: `AGENTS.md` 字符数 ≤ 10K（瘦身验收）
- VC4: `readlink CLAUDE.md` 显示 `AGENTS.md`
- VC5: 路由漂移 0 mismatch
- VC6: 活文档（README / AGENTS / docs/ 活文档）无对旧路径的失效引用
- VC7: 每阶段独立 commit 可单独 revert
