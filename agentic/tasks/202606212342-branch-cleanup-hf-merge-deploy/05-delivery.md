# 05 交付总结与闭环 —— 分支/worktree 清理 + HF 分支合并部署

> 任务 ID：`202606212342-branch-cleanup-hf-merge-deploy`
> 性质：仓库维护 + feature 分支合并入 main + 前端 Docker 重部署
> 状态：**已闭环（合并已推送 origin，frontend 已重部署并症状级验证通过）**
> 日期：2026-06-21

---

## 一、任务目标

1. 扫描全部分支，分清「已合并」「已废弃」「需保留」，给出清理清单并执行
2. 清理失效 worktree 注册项与磁盘上的孤立 worktree 目录
3. 把 `origin` 远端地址从旧 `quboliu` 路径更新到新 `quboliu` 地址
4. 把 `feat/homepage-hf-redesign`（全站 HF 化重设计）合并入 `main`、清理分支与目录、重编译部署到 Docker

---

## 二、关键发现与决策

- **合并类型**：`feat/homepage-hf-redesign` 领先 `main` 19 commit，且 `main` 为其祖先 → **fast-forward 合并**，无冲突。
- **改动范围纯前端**：19 commit 改动集中在 `web/`（75 文件）+ `agentic/` 文档 + `.agents/` skill，**0 后端 Go（pkg/internal/cmd）改动** → 部署只需重建 `frontend` 服务。
- **squash 合并识别**：`ua-cards-*` 系列虽 tip 不是 main 祖先，但新增文件已存在于 main（如 `cardsUaGraphGuards.ts`），判定为 squash 合并、可删。
- **抢救项**：
  - `ui-replicate` skill + playbook（仅存于 anatomy 分支 commit `7daecf92`，main/HF 都没有）→ `cherry-pick` 进 HF 分支（`3dd26f4c`）。
  - `ui-redesign-linear` 整套任务文档 + 14 张截图（从未 commit，仅存于即将删除的 worktree）→ 归档进仓库（`ac094a0a`）。
- **stray `server` 二进制**：仓库根的 63MB 文件为本地 `go build` 残留 ELF aarch64 二进制 → 加入 `.gitignore`（`/server`），不入库。
- **worktree 全 prunable 根因**：整个工作区从 `WorkSpace/ResumeProj/...` 移动到 `WorkSpace/Aranya/ResumeProj/...`，git worktree 注册项指向旧路径失效；磁盘目录随树移动到新位置成为孤立目录。
- **root 卷残留事故复现**：`code-scalpel-temp-job-path-filenames/deployments/.data/server-memories` 为 root 所有（worktree 内跑过相对 bind mount 的 compose），非 root 删不掉 → 需 `sudo rm`，与 AGENTS.md「Docker 资源约束」第四条所述事故一致。
- **远端 push**：经用户确认，合并后 `push origin main`（与该仓库历史上直推 main 的工作流一致）。

---

## 三、变更说明（执行结果）

### 3.1 分支清理（三轮累计：本地删 22、远端删 11）

| 类别 | 分支 | 处置 |
| --- | --- | --- |
| 已完全合并（tip 祖先） | `backup/power-diagram-glyph-20260615`、`feat/graph-cards-view`、`feat/graph-click-info-panel`、`feat/ua-cards-project-overview-parity`、`feat/ui-redesign-{github,linear,notion}`、`fix/ua-cards-onboarding-dismiss-parity` | 删本地 |
| squash 合并 | `feat/ua-cards-{graph-contracts,knowledge-canvas-prototype,parity-smoke,nodeinfo-parity-slice}`、`feat/symbol-radial-layout`、`feat/homepage-font-copy-polish` | 删本地 |
| 废弃/自述过时 | `feat/ui-redesign-{hf,vercel}`、`fix/intra-package-fill`、`research/graph-info-panel-backend` | 删本地 |
| 抢救后删除 | `feat/homepage-anatomy-frontend` | 抢救 skill 后删本地+远端 |
| 路网三兄弟（被 power-diagram 取代） | `fix/graph-symbol-road-router`、`fix/hide-map-background-roads`、`fix/temp-job-path-filenames` | 删本地+远端 |
| 已合并远端 | `feat/diagram-paradigm-s2b/s3`、`feat/engine-skill`、`feat/phase-c-aggregation`、`feat/phase-c2-promote`、`feat/graph-cards-view`、`feat/ua-cards-parity-smoke` | 删远端 |

### 3.2 worktree / 磁盘清理

- `git worktree prune`：清掉 18 个失效注册项（注册表收敛到 1 个活跃主树）
- 删除 19 个孤立 worktree 目录（含一个 root-owned 残留经 `sudo rm`），**回收约 22 GB**
- 删空命名空间目录 `feat/`、`fix/`
- **未碰**用户内容目录 `主页设计探索/`、`设计参照/`

### 3.3 origin 地址更新

- `git@gh-ha:quboliu/code-scalpel.git` → `git@gh-ha:quboliu/code-scalpel.git`
- 保留 `gh-ha` SSH 别名（绑定 `id_ed25519_github_quboliu`，走 ssh.github.com:443），仅改 owner 路径
- `git ls-remote` 验证：直接返回 main ref，无 "repository moved" 重定向警告

### 3.4 HF 分支合并 + 部署

| 步骤 | 结果 |
| --- | --- |
| 收口提交 | `82c70f3b`：调研任务文档（zod-reseed / cross-lang-audit）+ csui neo4j 健康检查依赖 + `.gitignore` 忽略 `/server` |
| 合并 main | fast-forward `9a599265 → 82c70f3b`（无冲突）|
| 删分支 | `feat/homepage-hf-redesign` 已删 |
| push origin | `9a599265..82c70f3b  main -> main` |
| 部署 | `scripts/deploy-frontend-cached.sh` → frontend 镜像重建（源码无变化 → 构建层全 cache）+ 容器 recreate |

---

## 四、闭环验收（症状级）

- frontend 容器：recreate 后 `Up`，Next.js 日志 `✓ Ready in 65ms`
- HTTP 冒烟（宿主 `localhost:3000`）：`/`、`/codesets`、`/market`、`/skills`、`/login` **全部 200**
- 首页 SSR 渲染真实 HF 内容：title `Code Scalpel`、nav×10、codeset/skill/market/workbench 标识齐全
- 无可见错误边界文案；HTML 中的 `500` 经核为首页装饰性「HTTP 状态码/方法」展示内容，非渲染错误
- 构建全 cache 经解释：HF 代码在开发期已逐页增量构建并 live 验收，本次合并未改 `web/app` 内容，容器虽 recreate 但镜像即此前已验收版本，符合预期

**最终状态**：本地分支仅 `main`（=origin/main=`82c70f3b`）、`release/1.x`；远端业务分支仅 `origin/main`、`origin/release/1.x`（+ 8 个 dependabot 自动分支）；live frontend 容器运行最新镜像。

---

## 五、遗留与提示（非本任务范围）

1. **丢弃项**：anatomy worktree 内一个未跟踪的 `agentic/tasks/202606110233-anatomy-diagram-optimize/codex-prompt.md` 随目录删除（用户只要 skill）。如需可从 reflog/对象库（GC 前）恢复 anatomy commit `131b1695`。
2. **stray `server` 二进制**：已 gitignore，文件仍在磁盘，可 `rm server` 回收 63MB。
3. **依赖漏洞**：GitHub 报告默认分支 100 个依赖漏洞（1 critical / 31 high），对应 8 个 dependabot 分支待处理 —— 建议另起一轮过 dependabot PR。
4. **运行栈 working_dir 标签**：live `deployments` 项目的 compose config-files 标签仍指向旧路径，但本次 `--no-deps --build frontend` recreate 按项目名 `deployments` 正确命中现有栈，未受影响。
