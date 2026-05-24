# Claude 独立方案

- 作者：claude（opus-4-7）
- 不参考 codex 方案

## 1. 路由与目录组织

```text
(dashboard)/workbench/
├── layout.tsx           ← Tabs + 子页容器（参考 tack/layout.tsx 模式）
├── page.tsx             ← 总览（3 张卡片：Draw 现已可用 / Doc 即将上线 / Code 即将上线）
├── draw/                ← 整个原 draw/ 模块 git mv 到这里
│   ├── page.tsx
│   ├── DrawShell.tsx
│   ├── components/
│   ├── hooks/
│   └── lib/
├── doc/
│   └── page.tsx         ← 占位 "Coming soon"
└── code/
    └── page.tsx         ← 占位 "Coming soon"
```

**`/workbench` 主页选择总览而非 redirect**：让用户看到三种能力的入口卡片，建立 "workbench = 三种生成能力" 的 mental model。redirect 会让用户体感"只有 draw"，不利于业务铺垫。

**doc/code 占位选择真页面而非禁用 Tab**：page.tsx 渲染 "Coming soon" 卡片 + 一句 "本能力正在开发中" 提示，比 Tab 上挂"禁用"角标更体面，且未来切换到真业务时仅替换 page.tsx 内容。

## 2. layout.tsx 设计

**选择 Tab 顶栏（参考 tack）**，理由：
- UI 学习成本低，与 tack 风格一致
- doc/code 是 first-class 子模块，Tab 显式切换最直观
- 侧栏 Tab 在 doc/code 没实施前显得"摆设"过重

**挑战**：DrawShell 已占满（左 AIChat + 右画布 + 顶栏 + 浮窗 + 对话框），外层加 Tab 顶栏会挤掉 ~36-48px 垂直空间。

**应对**：
- workbench Tab 顶栏精简，高度控制在 36px（比 tack 的 ~52px 更瘦，仅 4 个 Tab 文字）
- DrawShell 内部高度用 `flex-1 min-h-0` 自适应填充，不硬编码 100vh
- 若 DrawShell 已经依赖 `h-screen` / `100vh` 这种硬编码（需 codex 检查），需小改让它走父容器 flex

**Tabs**：
- Overview（指 `/workbench`，exact）
- Draw（指 `/workbench/draw`）
- Doc（指 `/workbench/doc`）
- Code（指 `/workbench/code`）

不放 Overview Tab 也行（点 Workbench 标题回总览），但加上 Overview Tab 与 tack 模式一致，cognitively safer。

## 3. 跨模块引用更新策略

### middleware.ts

**完全删除整个文件**。理由：
- 老 `/draw?engine=…` 兼容是 task 202605xxxxx 历史遗留，当时 `/draw` 还在
- 现在 `/draw` 整体 404，老兼容自然失效
- middleware.ts 仅 match `/draw`，删了它整个文件即可（确认 grep 无其他 matcher 后）
- 不需要给 `/workbench/draw?engine=…` 加新 middleware，因为 `?engine` 参数已 deprecate 多月

### DiagramDetailDrawer hash 链接

```tsx
// 当前
href={`/draw#load-diagram=${diagram.id}`}
// 新
href={`/workbench/draw#load-diagram=${diagram.id}`}
```

**不引入命名常量**：只有一处用，抽象反而增加 cognitive load；CLAUDE.md "三行重复优于过早抽象"。

## 4. i18n 键变更范围

| 操作 | 键 | 值 (en/zh) |
|---|---|---|
| 改键名 | `layout.draw` → `layout.workbench` | "Workbench" / "工作台" |
| 改键名 | `home.nav.draw` → `home.nav.workbench` | "Workbench" / "工作台" |
| 改键名 | `home.module.draw.title` → `home.module.workbench.title` | "Workbench" / "工作台" |
| 改键名 + 改值 | `home.module.draw.desc` → `home.module.workbench.desc` | "Draft diagrams, docs, and code in one unified workspace." / "在一个统一工作台里生成图、文、代码三类产物。" |
| **保留** | `draw.loadedDiagram` / `draw.emptyDiagram` / `draw.loadFailed` | 不变（draw 子模块内部 toast） |
| **保留键名 + 改值** | `diagramSets.noInlinePreview` | "...Open in Workbench to view." / "...请在 Workbench 中打开查看" |
| 新增 | `workbench.subtitle` | "Generate diagrams, docs, and code in one workspace." / "在统一工作台里生成图、文、代码" |
| 新增 | `workbench.tabOverview` | "Overview" / "总览" |
| 新增 | `workbench.tabDraw` | "Draw" / "绘图" |
| 新增 | `workbench.tabDoc` | "Doc" / "文档" |
| 新增 | `workbench.tabCode` | "Code" / "代码" |
| 新增 | `workbench.cards.draw.title` | "Draw" / "绘图" |
| 新增 | `workbench.cards.draw.desc` | "Mermaid, PlantUML, D2, Graphviz, Excalidraw 等图表生成与编辑。" |
| 新增 | `workbench.cards.doc.title` | "Doc" / "文档" |
| 新增 | `workbench.cards.doc.desc` | "结构化文档与 markdown 生成（即将上线）" |
| 新增 | `workbench.cards.code.title` | "Code" / "代码" |
| 新增 | `workbench.cards.code.desc` | "代码片段与脚本生成（即将上线）" |
| 新增 | `workbench.comingSoon` | "Coming soon" / "即将上线" |
| 新增 | `workbench.doc.placeholder` | "文档生成能力正在开发中。" |
| 新增 | `workbench.code.placeholder` | "代码生成能力正在开发中。" |

## 5. 实施顺序（codex fast 模式 commit 粒度）

**单 commit 完成结构改动 + 跨模块更新 + i18n**；文档收口为第 2 commit。

按 codex 执行顺序：

1. `git mv 'web/app/src/app/(dashboard)/draw' 'web/app/src/app/(dashboard)/workbench/draw'`
2. Write `(dashboard)/workbench/layout.tsx` —— 复用 tack/layout.tsx 模板，tabs=4
3. Write `(dashboard)/workbench/page.tsx` —— 3 张卡片总览
4. Write `(dashboard)/workbench/doc/page.tsx` —— 占位
5. Write `(dashboard)/workbench/code/page.tsx` —— 占位
6. **删除** `web/app/src/middleware.ts`（先 grep 确认无其他 matcher）
7. Edit `app/page.tsx` —— 2 处 href + 3 i18n 键 + 卡片 desc
8. Edit `diagram-sets/page.tsx` —— "新建空白图" link + 注释字眼
9. Edit `diagram-sets/_components/DiagramDetailDrawer.tsx` —— hash 链接
10. Edit `components/layout/top-navbar.tsx` —— navItems 第 7 项
11. Edit `lib/i18n.tsx` —— 4 键改名 + 10+ 新键（en + zh 两份）
12. （重要）若 DrawShell 用 `h-screen`/`100vh`：改 `flex-1 min-h-0`
13. `rm -rf web/app/.next/types/app/(dashboard)/draw web/app/.next/types/app/(dashboard)/workbench`
14. `npx tsc --noEmit`（必须 exit 0）
15. `npx vitest run`（必须 81+ passed）
16. `cd deployments && docker compose up -d --build frontend`
17. curl 路由矩阵（详见第 6 节）

## 6. 验证策略

### 自动验证

| 项 | 命令 | 期望 |
|---|---|---|
| 残留 | `grep -rIn "'/draw\|\"/draw\|/draw#" web/app/src` | 仅留 `app/api/draw/render/` 后端 route（白名单） |
| 残留 | `grep -rIn "from.*'@/app/(dashboard)/draw'" web/app/src` | 空 |
| TS | `npx tsc --noEmit` | exit 0 |
| 单测 | `npx vitest run` | 81+ passed |
| 路由矩阵 | curl `/`, `/workbench`, `/workbench/{draw,doc,code}`, `/draw`, `/draw?engine=v2` | 5×200 + 2×404 |
| HTML | `curl /` \| grep "Workbench" | 命中 |

### 浏览器症状级（用户在 192.168.67.3）

| 优先级 | 项 | 验证方式 |
|---|---|---|
| P0 | `/workbench/draw#load-diagram=<uuid>` 从 diagram-sets 详情跳转能加载图集 | 从 `/diagram-sets` 列表进图集详情 → "Open in Workbench" → 看图集名是否加载 |
| P0 | AIChat 流式对话 + Agent 修改 source | 发一句"画一个流程图" |
| P0 | Save 与 Export | DrawShell 顶栏 Save / Export PNG |
| P1 | Excalidraw 画布加载（前次 Draw v3 重点） | 切引擎到 Excalidraw |
| P1 | DrawIO iframe 加载 | 切引擎到 DrawIO |
| P1 | Mermaid / PlantUML / D2 / Graphviz / Markmap 5 引擎渲染 | 各切一次 |
| P2 | 顶栏 / 首页卡片显示 "Workbench" 标签 | 看 nav + 首页 |
| P2 | `/workbench/doc` 与 `/workbench/code` 占位页面 | 切 Tab |
| P3 | 旧链接 `/draw` 浏览器 404 | 直接访问 |

## 7. 风险与替代

### 最大风险

**DrawShell 高度溢出**：DrawShell 已是全屏布局，外层 workbench Tab 顶栏 +36px 后，若 DrawShell 用了 `h-screen`/`100vh` 硬编码，画布会溢出底部。

**缓解**：codex 实施时先 grep `h-screen\|100vh\|calc(100vh` in `(dashboard)/draw`，找到全部硬编码后改 `flex-1 min-h-0`，让父容器（workbench layout）的 flex column 来推算高度。

### 替代方案

**双轨并行（不推荐）**：保留 `/draw` 作为 `/workbench/draw` 的 re-export 别名；用户两边都能进；一段时间后再 retire `/draw`。
- ❌ 违反 CLAUDE.md "no backward-compat hacks"
- ❌ 增加 mental load 与维护负担
- ❌ 前次 tack 任务已硬切验证用户接受

**所以**：单 commit 全量 git mv + 硬切，是最直、风险可控（grep + tsc + 浏览器三重把关）的路径。

## 8. 给 codex 实施时的 Do/Don't 提示

**Do**：
- 用 `git mv` 而非 cp+rm，保历史
- 每改一个跨模块文件就 grep 一次该文件确认无遗留
- DrawShell 与 components/* 内部一律不动业务逻辑
- 占位页用最小代码（card + 一句话 + Sparkles icon），不引入新依赖

**Don't**：
- 不要重命名 `(dashboard)/draw` 内的任何文件
- 不要动 `api.diagramSets` 任何调用
- 不要动 `/api/draw/render` server route 目录
- 不要保留 middleware.ts（除非有非 `/draw` 的 matcher）
- 不要保留 `draw.*` i18n 键的旧值
- 不要为 doc/code 占位页加任何业务依赖（react-query / api 调用都不要）
