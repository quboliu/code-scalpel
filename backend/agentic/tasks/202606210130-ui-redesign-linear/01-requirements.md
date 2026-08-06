# 01 需求分析 —— Code Scalpel 全站 UI 重设计（Linear 方向）

## 背景

Code Scalpel 前端（`web/app`，Next.js app router）需要从既有 HuggingFace 风格升级到对标 **Linear** 的「极简高密度 SaaS」视觉语言。本任务是「五路方向探索」中的 Linear 一路，在独立 worktree（`feat/ui-redesign-linear`）内完成并独立部署到 `:3011` 供用户亲自验收。

本任务为**接手被中途打断的任务**：上一轮 agent 因账号限额停在实现中途，改动保留在 worktree。本轮在其基础上继续完成，不推倒重来。

## 目标

- 建立 Linear 设计语言：中性冷灰阶 + 单一冷强调色（靛蓝 `#5E6AD2`）、1px 细边框、紧凑行高、键盘优先 + 命令面板、克制阴影、微妙 hover/focus，**仅亮色模式**。
- 设计系统统一（Tailwind tokens + 全局 CSS + 核心组件库），让全站约 60 页通过 token 自动继承新风格。
- 12 个核心页深度打磨：`/`、`/login`(+`/register`)、`/codesets`、`/codesets/[id]`、graph/map、`files`、`analysis`、`insights`、`/market`、`/skills`、`/tasks`、`/workbench`。
- 引入全站命令面板（⌘K / Ctrl+K）作为 Linear 标志性键盘优先交互。
- 独立部署到 `:3011`，puppeteer 运行级自验，worktree commit（不 push）。

## 非目标

- 不改数据层（`src/lib/api.ts`、各页数据获取调用保持不变）。
- 不重写 graph 的 deck.gl / canvas 渲染（黑盒，只改周边 chrome 与配色）。
- 不动后端、不动主站、不改业务逻辑、不增删功能。
- 不做暗色模式打磨（暗色/暖色不在本方向范围）。

## 用户故事

- 作为产品评审者，我打开任意页面，第一眼就能感受到「Linear 同级商业产品」的克制、精致、高密度，而非学生作业。
- 作为高频用户，我按 ⌘K 能立即唤起命令面板，键盘上下键 + 回车跳转任意模块/动作，无需鼠标。
- 作为现有用户，所有原有路由、真实数据、交互能力 1:1 保留，没有任何功能因换皮而丢失。

## 输入输出

- 输入：现有 `web/app` 前端 + 共用后端（API `http://localhost:8085/api/v1`，1 个 Go 样例项目 prometheus）。
- 输出：Linear 化的前端镜像 `csui-frontend-linear:latest`，部署在 `http://localhost:3011`。

## 影响范围

- 设计系统：`tailwind.config.js`、`globals.css`、`ui/button`、`ui/card`。
- 外壳：`top-navbar.tsx`、`(dashboard)/layout.tsx`，新增 `layout/command-palette.tsx`。
- 核心页：landing / auth / codesets 系列 / market / skills / tasks / workbench 等。
- 其余页：通过语义 token 自动继承。

## 约束（8 条红线，逐条遵守）

1. 绝不碰主站 `codescalpel-*`；绝不跑 `docker compose`；共用后端 `csui-*` 只读不重启。
2. 仅浅色，无暖色基调（金/橙/棕渐变与品牌色泄漏一律清除；语义 warning 黄保留）。
3. 不丢功能（对等才算过）。
4. 不动数据层 `src/lib/api.ts`。
5. 诚实报告，结论以 puppeteer 截图 + console error 为准。
6. graph 渲染当黑盒，只改 chrome。
7. 仅 `docker build/run/rm` 自己的 `csui-frontend-linear` 容器。
8. 数据卷不落 worktree。

## 风险

- 接手他人中途改动，需先对齐其设计决策再扩展，避免风格分叉。
- 暖色泄漏分散在 70+ 文件，需区分「装饰性暖色基调」（清除）与「语义状态色」（保留）。
- 外壳改动（navbar）牵动全站，且与既有 Cody 吉祥物 fixed 栖木有几何耦合。

## 验收标准

- build 零报错；部署 `:3011` 可访问。
- 12 核心页 puppeteer 截图渲染正确、真实数据加载、console error = 0。
- 命令面板 ⌘K 可唤起、可键盘导航。
- 视觉上明确呈现 Linear 语言（冷灰 + 靛蓝 + 细边框 + 高密度）。
- 无功能丢失、无破版、无暖色基调泄漏。
