# 01 需求分析 —— UI 重设计 5 路并行探索

## 背景

当前整个仓库前端（`web/app`，Next.js app router，约 60 个路由页面）的 UI 偏「幼稚 / 学生大作业」感，缺乏业界级商业审美。需要做一次彻底的视觉与交互重设计探索。

## 目标

- 在 `main` 基线上开 **5 个 worktree**，派 **5 个 subagent** 各自独立做一份**风格截然不同**的 UI 重设计。
- 每份对标一个业界顶级产品方向，并在动手前先做**检索 / 竞品分析**（多参考、不单一对标）：
  1. Hugging Face —— `feat/ui-redesign-hf`
  2. Linear —— `feat/ui-redesign-linear`
  3. Vercel / Stripe —— `feat/ui-redesign-vercel`
  4. Notion —— `feat/ui-redesign-notion`
  5. GitHub / Sourcegraph —— `feat/ui-redesign-github`
- 5 份**全部独立部署**到 5 个端口（3010–3014），用户逐一亲自验证、对比挑选最优。
- 覆盖策略：**统一设计系统（tokens / 导航 / 外壳 / 组件库）+ ~12 个核心页深度重做 + 其余页面自动继承**。

## 用户故事

作为产品负责人，我希望同时看到 5 套独立部署、风格迥异的全站 UI 方案，每套都基于同一份真实 Go 项目数据，这样我能在真实交互中横向对比，挑出最符合商业审美的方向作为后续主线。

## 输入 / 输出

- 输入：现有 `web/app` 前端 + 现有后端 API。
- 输出：5 个 worktree 各自的前端重设计代码 + 5 个独立部署的前端容器（3010–3014）+ 各自的 01–05 工作流文档。

## 约束（硬性）

1. **绝不碰主站**：不动 `codescalpel-*` 主栈容器 / 卷 / 端口 / DB。这是第一不变量。
2. **仅浅色主题**：白色 / 浅色基调，不要黑色或深色基调，**也不要暖色基调**（金/橙等）。黑色只能用于组件级（按钮等）。对标 Vercel/Stripe 亮色模式。参见记忆 `feedback_ui_no_dark_base`。
3. **不丢功能**：重设计不得破坏任何现有路由 / 数据加载 / 交互能力；对等才算过。参见 `feedback_no_function_loss_elegant_refactor`。
4. **共用后端**：5 份前端共用一套**隔离 Go-only 后端**（非主站）。只 seed / 解析**一份 Go(gin) 仓库**，不解析其余 6 语言（避免冗余）。
5. 每个 agent 必须遵守仓库 CLAUDE.md 工作流（落盘 01–05 + commands.md）。
6. 不 push（用户先验收）；worktree 内 commit 可以。

## 影响范围

- 新增：隔离后端栈（`deployments/docker-compose.csui.yml`）、5 个 worktree、5 个前端容器、1 处后端 seed 开关（默认关闭，不影响主栈）。
- 不变：主栈一切。

## 风险

- 资源：隔离后端（~11 容器）+ 5 个前端镜像，磁盘/内存压力（本机磁盘紧张）。验收后即焚。
- 质量：subagent 易系统性夸大、易做浅或做坏（参见 `lessons_probe_overstates_verify_by_running`）→ 必须 puppeteer 症状级自验 + console error 门禁 + 功能对等。
- 端口/容器名冲突 → 严格分配，写进各 agent prompt。

## 验收

- 隔离后端健康，列表页只显示 **1 个 Go(gin) codeset**。
- 5 个前端各自在 3010–3014 可访问、可登录、核心页渲染真实数据、无致命 console error。
- 5 份风格明显不同、均为浅色、均达到商业审美门槛、均不丢功能。
- 用户横向对比后选出最优。
