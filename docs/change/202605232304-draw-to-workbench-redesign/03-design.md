# 03 - 方案设计（合并版）

- Task ID: 202605232304-draw-to-workbench-redesign
- 日期：2026-05-23
- 合并来源：`_claude-design.md` + `_codex-design-raw.md`

## 一、三方协作记录

| 角色 | 产物 | 关键贡献 |
|---|---|---|
| claude | `_claude-design.md`，文档主线 + i18n 文案具体值 + h-screen 主动检查 | 主线 |
| codex spark | `_codex-design-raw.md`，强调 5-commit 拆分 + 路由常量化 + DrawShell TopToolbar 不隐藏 | 独立第二方案 |
| agy | 不参与本次设计（用户上次约束：agy 仅 review，本次任务无 review 环节） | — |

两份方案在 10/12 维度上一致；2 处分歧已 trade-off 决断：

| 分歧 | claude 立场 | codex 立场 | **最终选择** | 理由 |
|---|---|---|---|---|
| commit 粒度 | 1 commit | 5 commits | **1 commit** | 机械 rename + 引用更新，单 commit 更利于 revert；codex 拆分有 audit 价值但代价是 5 次 tsc/build 切换 |
| hash 链接常量化 | 直接字符串 | 抽 `routes/workbench.ts` | **直接字符串** | 仅 1-2 处用；CLAUDE.md "三行重复优于过早抽象"；常量化反增 cognitive load |

## 二、最终方案

### 2.1 路由与目录组织

```text
web/app/src/app/(dashboard)/workbench/
├── layout.tsx              ← Tabs 容器（参考 tack/layout.tsx 模板，4 Tab）
├── page.tsx                ← 总览（3 张卡片：Draw 可用 / Doc 即将上线 / Code 即将上线）
├── draw/                   ← 原 (dashboard)/draw/ git mv 到这里（46 文件，不动内部）
│   ├── page.tsx
│   ├── DrawShell.tsx
│   ├── components/
│   ├── hooks/
│   └── lib/
├── doc/
│   └── page.tsx            ← 占位 "Coming soon"
└── code/
    └── page.tsx            ← 占位 "Coming soon"
```

**关键决断**：
- `/workbench` 主页用**总览页**，不 redirect 到 `/workbench/draw`。理由：建立"workbench = 三种生成能力"mental model；占位页可被书签/分享
- doc/code 用**真 page.tsx**渲染 "Coming soon" + sparkles icon + 一句"本能力正在开发中"
- draw 子目录**整目录 git mv，不动任何内部文件**（保 git 历史 + 保 import）

### 2.2 layout.tsx 设计

参考 `tack/layout.tsx`，4 Tab：

```text
Overview (exact=true)  →  /workbench
Draw                   →  /workbench/draw
Doc                    →  /workbench/doc
Code                   →  /workbench/code
```

- Tab 顶栏精简（~36px）；不放页面标题（节省空间，避免与 DrawShell TopToolbar 重叠）
- 内容区：`flex-1 min-h-0 overflow-hidden`
- **DrawShell 内部 TopToolbar 保留**（引擎/Save/Export 是核心编辑动作，不能被外层 Tab 替代）
- 高度链路：dashboard layout (`h-screen flex flex-col`) → workbench layout (`flex-1 min-h-0 flex flex-col`) → Tab + 内容 (`flex-1 min-h-0`) → DrawShell (`h-full`)

**实施风险**：若 DrawShell / ResizableShell / CanvasArea 用 `h-screen` / `100vh` / `calc(100vh - ...)` 硬编码，外层 +36px Tab 后会溢出。
**应对**：codex 实施时先 grep `h-screen|100vh|calc(100vh` 在 `(dashboard)/workbench/draw/`，遇到硬编码改 `h-full` / `flex-1 min-h-0`。

### 2.3 跨模块引用更新

| 文件 | 改动 |
|---|---|
| `web/app/src/middleware.ts` | **整文件删除**（仅 match `/draw`，老 engine 兼容已 deprecated，且 `/draw` 整体 404） |
| `web/app/src/app/page.tsx:46` | `'/draw'` → `'/workbench'`；i18n 键 `home.module.draw.{title,desc}` → `home.module.workbench.{title,desc}` |
| `web/app/src/app/page.tsx:72` | `"/draw"` → `"/workbench"`；i18n `home.nav.draw` → `home.nav.workbench` |
| `web/app/src/app/(dashboard)/diagram-sets/page.tsx:79` | 注释中的 `\`/draw\`` → `\`/workbench/draw\`` |
| `web/app/src/app/(dashboard)/diagram-sets/page.tsx:84` | href `'/draw'` → `'/workbench/draw'` |
| `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx:167` | `\`/draw#load-diagram=...\`` → `\`/workbench/draw#load-diagram=...\`` |
| `web/app/src/components/layout/top-navbar.tsx:52` | href `'/draw'` → `'/workbench'`；label `t('layout.draw')` → `t('layout.workbench')`；icon **保留** PenTool（或改 Sparkles，待定） |

### 2.4 i18n 键变更范围

#### 保留（draw 子模块内部 toast）

| 键 | 不变 |
|---|---|
| `draw.loadedDiagram` | 不变（DrawShell 内部 toast） |
| `draw.emptyDiagram` | 不变 |
| `draw.loadFailed` | 不变 |

#### 改键名 + 改值

| 旧键 | 新键 | en 新值 | zh 新值 |
|---|---|---|---|
| `layout.draw` | `layout.workbench` | Workbench | 工作台 |
| `home.nav.draw` | `home.nav.workbench` | Workbench | 工作台 |
| `home.module.draw.title` | `home.module.workbench.title` | Workbench | 工作台 |
| `home.module.draw.desc` | `home.module.workbench.desc` | Draft diagrams, docs, and code in one unified workspace. | 在一个统一工作台里生成图、文、代码三类产物。 |

#### 改值（键名保留）

| 键 | en 新值 | zh 新值 |
|---|---|---|
| `diagramSets.noInlinePreview` | Engine ({engine}) has no inline preview. Open in Workbench to view. | 该引擎（{engine}）暂无内嵌预览，请在 Workbench 中打开查看 |

#### 新增

| 键 | en | zh |
|---|---|---|
| `workbench.subtitle` | Draft diagrams, docs, and code in one unified workspace. | 在统一工作台中生成图、文、代码 |
| `workbench.tabOverview` | Overview | 总览 |
| `workbench.tabDraw` | Draw | 绘图 |
| `workbench.tabDoc` | Doc | 文档 |
| `workbench.tabCode` | Code | 代码 |
| `workbench.cards.draw.title` | Draw | 绘图 |
| `workbench.cards.draw.desc` | Mermaid, PlantUML, D2, Graphviz, Excalidraw, and Markmap diagrams. | Mermaid、PlantUML、D2、Graphviz、Excalidraw、Markmap 等图表生成与编辑 |
| `workbench.cards.draw.cta` | Open Draw | 进入绘图 |
| `workbench.cards.doc.title` | Doc | 文档 |
| `workbench.cards.doc.desc` | Structured document and markdown generation (coming soon). | 结构化文档与 markdown 生成（即将上线） |
| `workbench.cards.code.title` | Code | 代码 |
| `workbench.cards.code.desc` | Code snippet and script generation (coming soon). | 代码片段与脚本生成（即将上线） |
| `workbench.comingSoon` | Coming soon | 即将上线 |
| `workbench.doc.placeholder` | Document generation is under development. | 文档生成能力正在开发中 |
| `workbench.code.placeholder` | Code generation is under development. | 代码生成能力正在开发中 |

### 2.5 实施步骤（codex fast 模式，单 commit）

按 codex 实施顺序：

1. `git mv 'web/app/src/app/(dashboard)/draw' 'web/app/src/app/(dashboard)/workbench/draw'`
2. Write `(dashboard)/workbench/layout.tsx`（复用 tack 模式，4 tabs）
3. Write `(dashboard)/workbench/page.tsx`（3 张总览卡片）
4. Write `(dashboard)/workbench/doc/page.tsx`（占位）
5. Write `(dashboard)/workbench/code/page.tsx`（占位）
6. **删除** `web/app/src/middleware.ts`（已 grep 确认仅 match `/draw`）
7. Edit `app/page.tsx`（2 处 href + 3 处 i18n 键）
8. Edit `diagram-sets/page.tsx`（注释 + href）
9. Edit `diagram-sets/_components/DiagramDetailDrawer.tsx`（hash 链接）
10. Edit `components/layout/top-navbar.tsx`（href + i18n 键）
11. Edit `lib/i18n.tsx`（4 键改名 + 5 值改 + 15 新键，en + zh 两份）
12. grep `h-screen|100vh|calc(100vh` in `(dashboard)/workbench/draw/`；若有，改 `h-full`/`flex-1 min-h-0`
13. `rm -rf web/app/.next/types/app/(dashboard)/draw web/app/.next/types/app/(dashboard)/workbench`
14. `npx tsc --noEmit`（必须 exit 0）
15. `npx vitest run`（必须 81+ passed）
16. 残留 grep 确认：`grep -rIn "'/draw\|\"/draw\|/draw#" web/app/src` 应只剩 `app/api/draw/render/` 与 `(dashboard)/workbench/draw/...`
17. `cd deployments && docker compose up -d --build frontend`
18. curl 路由矩阵

### 2.6 验证策略

#### 自动验证

| 项 | 命令 | 期望 |
|---|---|---|
| `/draw` UI 残留 | grep `'/draw\|"/draw` web/app/src（排除 api/draw/render） | 0（除 api/draw/render server route） |
| 旧 i18n 键残留 | grep `layout\.draw\|home\.module\.draw\.\|home\.nav\.draw` web/app/src | 0 |
| TS | tsc --noEmit | exit 0 |
| 单测 | vitest run | 81+ passed |
| 路由 | curl `/`, `/workbench`, `/workbench/{draw,doc,code}`, `/draw`, `/draw?engine=v2` | 5×200 + 2×404 |
| HTML | curl `/` 含 "Workbench" 字面 | ✅ |

#### 浏览器症状级（P0 必测，P1 抽测，P2 可选）

| 优先级 | 项 | 验证方式 |
|---|---|---|
| **P0** | `/workbench/draw#load-diagram=<uuid>` 从 diagram-sets 详情跳转加载 | 详情 → "Open in Workbench" → 看图集是否进 DrawShell |
| **P0** | DrawShell AIChat 流式 + Save + Export | 发一句 prompt + 点 Save + 点 Export PNG |
| **P0** | Tab 切换 `/workbench/{overview→draw→doc→code→draw}` | URL + 视图一致，无堆叠/竞态 |
| P1 | Excalidraw / DrawIO 画布加载 | 切引擎到二者 |
| P1 | Mermaid / PlantUML / D2 / Graphviz / Markmap 渲染 | 切 5 引擎各一次 |
| P1 | "新建空白图"（diagram-sets 列表）跳转 `/workbench/draw` | 点击 |
| P2 | 顶栏 / 首页卡片显示 "Workbench" | 看 |
| P2 | doc/code 占位页正常显示 | 访问 |
| P3 | 旧 `/draw` 404 | 直接访问 |

## 三、回滚预案

**单 commit revert**：`git revert <hash>` 即可。

或手工：`git mv 'web/app/src/app/(dashboard)/workbench/draw' 'web/app/src/app/(dashboard)/draw'` + 反向替换 + 恢复 middleware.ts。

## 四、最大风险与缓解

| 风险 | 缓解 |
|---|---|
| DrawShell 高度溢出（h-screen 硬编码） | 实施步骤 12 主动 grep + 改 flex |
| 漏改某个 `/draw` 引用导致 404 | 残留 grep（步骤 16）兜底 |
| `.next/types` stale 类型错 | 步骤 13 主动清理 |
| Excalidraw / DrawIO 状态丢失（git mv 内部 import 路径） | 内部用 `@/*` 别名 import，目录移动不影响；fallback：tsc 兜底 |
| 用户书签 `/draw` 立即 404 | 用户已认可硬切策略（前次 tack 同策略） |
