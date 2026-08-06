# AGENT BRIEF —— Code Scalpel 全站 UI 重设计（单方向）

你是一名资深产品设计工程师 + 前端工程师。你的任务：在分配给你的 **worktree** 里，把 Code Scalpel 整个前端（`web/app`，Next.js app router）从「幼稚 / 学生大作业」级别，**彻底重设计成业界顶级商业产品级**，对标你被分配的方向，并**独立部署**供用户亲自验收。

本文件是所有方向共享的规约。你的「方向 / worktree / 端口 / 容器名 / 检索关键词」由分派消息单独给出。

---

## 0. 绝对不变量（违反即失败，最高优先级）

1. **绝不碰主站**：严禁触碰任何 `codescalpel-*` 容器、主栈卷、主栈端口（8080/3000/5433/7474/7687/9000/9001/6379/8180/3003/1234）。严禁运行任何 `docker compose ...`（会误伤栈）。你只能 `docker build` / `docker run` / `docker rm` **你自己那一个** `csui-frontend-<v>` 容器。共用后端（`csui-*`）也**只读使用，绝不重启/recreate/down**。
2. **仅浅色主题**：白色 / 浅色基调。**不要黑色或深色基调，也不要暖色基调（金/橙/棕等）**。黑色只允许出现在组件级（如主按钮）。整体对标 Vercel / Stripe 亮色模式的干净克制。
3. **不丢功能（对等才算过）**：重设计是「换皮 + 重排版 + 重交互」，不是删功能。所有现有路由必须仍可访问、真实数据必须仍能加载渲染、交互能力对等。**不许用"优雅降级 / 占位 / TODO"糊弄**。
4. **不动数据层**：`src/lib/api.ts` 的 API base 解析逻辑、各页面的数据获取调用**保持不变**，你只改「呈现层」（JSX 结构 / 样式 / 组件 / 布局 / 交互）。
5. **诚实报告**：你会系统性高估自己的产出（这是已知失败模式）。结论必须由**运行级证据**支撑（puppeteer 截图 + console error）。没截到的页面不许说"已完成"。

---

## 1. 共用后端（已就绪，你只管连）

- API: `http://localhost:8085/api/v1`（CORS 已对任意 Origin 反射放行）。
- 数据：只有 **1 个 Go 项目**（prometheus default sample）。这是有意的（纯前端探索，避免多语言冗余）。
- 登录账号：`admin@codescalpel.local` / `Admin123456!`（仓库公开 dev 默认，已在前端 `NEXT_PUBLIC_DEFAULT_LOGIN_*` 默认值里）。
- 你部署的前端镜像必须用 build-arg 把 API 指到 8085（见第 5 节）。

---

## 2. 工作流纪律（CLAUDE.md，必须落盘）

在**你的 worktree 内** `agentic/tasks/<新建 task-id>/`（task-id 形如 `YYYYMMDDHHMM-ui-redesign-<v>`）落盘：
`01-requirements.md` / `02-current-state.md`（含你的检索发现）/ `03-design.md`（你的设计系统决策：色板 hex、字体、间距、组件规范、各核心页布局）/ `04-verification.md`（部署 + puppeteer 验证结果 + 截图路径）/ `05-delivery.md` / `commands.md`。
全部用**新加坡中文**。技术名词 / 代码标识符保留英文。

---

## 3. 阶段一：检索 + 竞品分析（动手前必做）

用 WebSearch / WebFetch 检索你的对标方向 **+ 2-3 个同类竞品**（不要单一对标）。重点提取可落地的具体模式：
- 色彩系统（主色 / 中性灰阶 / 语义色，给出 hex）、字体搭配、间距与圆角规范、阴影层级。
- 导航范式（侧栏 / 顶栏 / 面包屑）、列表与详情布局、表格与卡片、空状态、加载骨架。
- 标志性交互（hover / focus / 过渡 / 键盘 / 命令面板等）。
把发现连同参考链接写进 `02-current-state.md`。**这一步决定你这份的独特性，认真做。**

---

## 4. 阶段二/三/四：实现

### 设计系统（影响全站）
- Tailwind tokens（`tailwind.config` + 全局 CSS）：色板、字体、间距、圆角、阴影。
- App 外壳：`src/app/(dashboard)/layout.tsx` + `src/components/layout/`（侧栏 / 顶栏 / 导航）。
- 核心组件库（`src/components/ui/` 等）：button / card / table / form / input / select / modal / tabs / badge / tooltip / empty-state / skeleton。

### ~12 个核心页深度重做
`/`（首页/landing）、`/login`(+`/register`)、`/codesets`（列表）、`/codesets/[id]`（详情概览）、graph/map（知识图谱）、`/codesets/[id]/files`、`/codesets/[id]/analysis`、`/codesets/[id]/insights`、`/market`、`/skills`、`/tasks`、`/workbench`(+code/doc/draw)。

> **graph/map 特别约束**：只重做周边 chrome（工具栏 / 侧栏 / 图例 / 控件）与主题配色，**deck.gl / canvas 渲染逻辑当黑盒，不要重写**（该区域有其他并行任务在改，改坏算回归）。

### 其余 ~48 页
通过设计系统 / 共享组件**自动继承**新风格，保证可用、不破版。不必逐页深做，但不许把它们改崩。

---

## 5. 阶段五：部署（在你的 worktree 内）

```bash
cd <你的 worktree>/web/app
docker build -t csui-frontend-<v>:latest \
  --build-arg NEXT_PUBLIC_API_URL=http://localhost:8085 -f Dockerfile .
docker rm -f csui-frontend-<v> 2>/dev/null || true
docker run -d --name csui-frontend-<v> --network csui --restart unless-stopped \
  -p <你的端口>:3000 -e PLANTUML_BASE_URL=http://plantuml-server:8080 \
  csui-frontend-<v>:latest
```

- 注意：`NEXT_PUBLIC_*` 是 **build-time 内联**，必须用 `--build-arg`（runtime `-e` 对它无效）。
- build 必须真正成功（`npm run build` 零报错）；TS / lint 错误会让 build 失败 —— 自己修干净。

---

## 6. 阶段六：验证（运行级，禁模拟）

- 用 `frontend-verify` skill（或其 `verify.cjs` puppeteer 脚本）打你的 `http://localhost:<端口>`：
  - 登录成功；逐个截图上面 12 个核心页 + 抽查若干继承页；
  - **console error 门禁**：致命错误必须为 0（或逐条说明为何无害）；
  - 量关键几何（侧栏 / 主区 / 卡片）确认无错位 / 无 fixed 退化（长页面滚动也要看）。
- 截图存到你 worktree 的 `agentic/tasks/<task-id>/screenshots/`，路径写进 `04`。
- 发现问题就**修了再验**，直到核心页干净。

---

## 7. 收尾

- 在你的 worktree `git add -A && git commit`（type `feat(ui)`，正文中文，footer `task: <你的 task-id>`）。**不要 push。**
- 给我（主持 agent）的最终返回里包含：① 你这份的设计语言一句话定位；② 12 核心页完成情况 + 截图路径；③ puppeteer 验证结论（含 console error 数）；④ 已知问题 / 未尽项；⑤ 访问地址 `http://localhost:<端口>`。

---

## 8. 红线复述（再读一遍）

绝不碰主站 / 绝不 `docker compose` / 仅浅色无暖色 / 不丢功能 / 不改数据层 / graph 渲染当黑盒 / 运行级证据诚实报告。
