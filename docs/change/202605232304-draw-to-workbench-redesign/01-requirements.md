# 01 - 需求分析

- Task ID: 202605232304-draw-to-workbench-redesign
- 日期：2026-05-23
- 任务级别：A 级（多文件功能重构 + 路由迁移 + i18n + 跨模块引用更新）

## 一、需求背景

当前 `/draw` 是独立的图表生成工作台（46 个 TS/TSX 文件，~2870 行；支持 Mermaid/PlantUML/D2/Graphviz/DrawIO/Excalidraw/Markmap 7 引擎；AIChat + Canvas + Source 三段式 UI）。

产品方向：把"绘图"、"文档生成"、"代码生成"三类**生成能力**统一收口在一个 `workbench` 模块下，
让用户在同一个工作台 mental model 中切换三种产物（diagram / doc / code）。

本任务的目标：
1. 把现有 `/draw` 迁移成 `/workbench/draw`，作为 workbench 模块的第一个子模块
2. 为后续 `/workbench/doc`、`/workbench/code` 预留位置（结构、tabs、i18n）
3. 同步更新所有跨模块引用（diagram-sets 详情页的 "Open in Draw"、首页卡片、顶部导航、i18n）

## 二、目标

- 主路由：`/draw` → `/workbench/draw`（路由 + 目录 git mv，保历史）
- 工作台壳：`/workbench/layout.tsx` 提供 Tab 容器（参考 `/tack` 模板），承载 `draw / doc / code` 三个子页 Tab
- 总览页：`/workbench/page.tsx` 提供三个生成能力的入口卡片
- 子页：`/workbench/draw/`（迁移现有 DrawShell 全套）、`/workbench/doc/page.tsx`（占位）、`/workbench/code/page.tsx`（占位）
- 顶部导航：原 "Draw" 项改为 "Workbench"，链接到 `/workbench`（标签 + i18n 都改）
- 首页：原 "Draw" 卡片改为 "Workbench" 卡片，desc 改写
- diagram-sets 详情页 "Open in Draw" 链接改指向 `/workbench/draw#load-diagram=<uuid>`
- 旧路由 `/draw` 硬切 404（与上次 tack 任务一致，不留 redirect）

## 三、非目标

- 不动 draw 内部组件实现 / 引擎适配器 / Agent 对话 / 持久化逻辑
- 不动后端 API：`api.diagramSets.*` 端点不改、`/api/draw/render` 端点 URL 不改（属稳定后端契约，UI 路径变化不应传染到后端 routing）
- 不实施 doc / code 真业务功能（仅占位"Coming soon"）
- 不动 `/diagram-sets`（图集管理 vs `/workbench/draw` 编辑，是两个分工：管理库 vs 编辑器）
- 不动后端域名 `draw` / `diagram` 字面（如 `draw.loadedDiagram` i18n key 可以保留前缀）

## 四、输入

- 当前路由：`web/app/src/app/(dashboard)/draw/`（46 文件，已 Explore 摸清）
- 当前 i18n 键：`layout.draw` / `draw.*` / `home.{nav,module}.draw*` / `diagramSets.noInlinePreview`（含 "Draw" 字面）
- 跨模块耦合点：
  - `diagram-sets/_components/DiagramDetailDrawer.tsx`（"Open in Draw" 按钮 + hash 链接）
  - `codesets/[id]/agent/run/[slug]/page.tsx`（调 `api.diagramSets`，**不**直接 import draw 模块代码）

## 五、输出

- 新路由结构：
  ```text
  /workbench                  ← 总览（三个能力的入口卡片）
  ├── /workbench/draw         ← 图表生成（迁移现有 DrawShell 全套）
  ├── /workbench/doc          ← 文档生成（占位）
  └── /workbench/code         ← 代码生成（占位）
  ```
- 新 i18n 命名空间：`workbench.*`（之前 tack 任务已腾空）
- 跨模块更新：DiagramDetailDrawer 链接 + 首页卡片 + 顶部导航 + i18n
- 5 件套交付文档

## 六、影响范围

- 源文件：~50 个（draw 全套 46 + 总览/layout/占位页 3 + 跨模块引用 4 + i18n）
- 路由 URL：1 主路由 + 3 子路由
- API：无变化
- 数据：无变化
- 后端：无变化

## 七、约束条件

- TypeScript 编译必须通过
- 现有单测必须不挂（vitest 81 passed 基线）
- draw 业务功能 0 回归（用户已实测的双击编辑 / IME / 1k 行 CSV 等无关；这里关注 draw 自身）
- 历史 `docs/change/` 任务目录的字面引用**不动**（历史快照）

## 八、风险点

| 风险 | 缓解 |
|---|---|
| 46 文件大面积移动后内部 import 路径全错 | 用 git mv 保历史；`@/` 别名 import 不受目录移动影响（webpack/TS path 别名指向 src/）；用 grep 验证零 `from '@/app/(dashboard)/draw'` 残留 |
| hash 协议 `#load-diagram=<uuid>` 链接断 | 改 DiagramDetailDrawer 的 href 拼接逻辑指向 `/workbench/draw` |
| `.next/types` stale 缓存类型错（已遇到） | 第一次 tsc 失败时清 `.next/types/app/(dashboard)/draw` |
| Excalidraw / Draw.io / Monaco 等大型依赖 dynamic import 路径硬编码 | grep `import\(.*draw` 看是否有字符串路径；多数应为静态 import 走别名 |
| 现有用户书签 `/draw` 立即 404 | 用户已认可硬切（前次 tack 同样硬切） |
| `diagramSets.noInlinePreview` 文案含 "Draw" 字面 | 改为 "Workbench" 或 "Workbench Draw" |
| 后端 `/api/draw/render` 路径残留"draw"字眼 | **保留**，不动；后端 API 路径独立于 UI 路由演进，乱改会破坏现有契约 |

## 九、验收标准

| AC | 项 | 评定方式 |
|---|---|---|
| AC1 | `/draw` 不再存在，访问返回 404 | curl 404 |
| AC2 | `/workbench`、`/workbench/{draw,doc,code}` 可用 | curl 200 |
| AC3 | `/workbench/draw` 完整继承现有 DrawShell 功能（AIChat / Canvas / Source / Save / Export） | 浏览器实测 |
| AC4 | 顶部导航第 X 项显示 "Workbench"（中英文），点击进入 `/workbench` | 浏览器实测 |
| AC5 | 首页模块卡片显示 "Workbench" | 浏览器实测 |
| AC6 | `/diagram-sets` 详情页 "Open in Draw" 按钮跳转到 `/workbench/draw#load-diagram=<uuid>` 且能正确加载 | 浏览器实测 |
| AC7 | `npx tsc --noEmit` 通过 | CLI |
| AC8 | `npx vitest run` 不挂（81+ passed） | CLI |
| AC9 | `docker compose up -d --build frontend` + curl 全部 200 | CLI |
| AC10 | 全仓库无 `/draw` 路径残留（docs/change 历史 + 后端 `/api/draw/render` 除外） | grep |
