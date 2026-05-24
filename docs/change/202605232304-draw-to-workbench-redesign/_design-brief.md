# 设计简报（共享上下文）

- Task ID: 202605232304-draw-to-workbench-redesign
- 日期：2026-05-23
- 目的：claude 与 codex 各自基于本简报独立出方案，最后由 claude 合并

## 任务一句话

把 `(dashboard)/draw/` 完整迁移为 `(dashboard)/workbench/draw/`；在 `(dashboard)/workbench/` 下建立壳（layout + 总览）并为 `doc`、`code` 两个未来子模块建占位；同步更新跨模块引用、i18n、middleware。

## 决断基线

1. 路由层级：`/workbench` 是新主入口；`/workbench/draw`、`/workbench/doc`、`/workbench/code` 是子路由
2. 命名空间：`tack` 任务已腾空 `workbench.*` i18n 键命名空间，可放心使用
3. 旧 `/draw` 硬切 404（继承前次 tack 任务策略，不留 redirect）
4. doc / code 子页：占位 "Coming soon"，**不**实施真业务
5. 后端 API：`api.diagramSets.*` + `/api/draw/render` 都**不动**（稳定后端契约，UI 路径变化不应传染后端）
6. 模板参考：`(dashboard)/tack/` 的 Tabs 容器 + 总览卡片模式
7. 实施由 codex fast 模式做；本步骤只出方案

## 现状关键事实（来自 Explore 报告）

- `(dashboard)/draw/` 共 ~46 文件 ~2870 行
- 内部 import 几乎只用 `@/*` 别名（不引用 `(dashboard)` 路径），目录移动不破 import
- 外部对 draw 无 import 耦合，仅 4 处 href + 1 hash 协议 + 共用 API
- middleware.ts 在 `/draw?engine=…` 老入口做 hard 404
- `diagramSets.noInlinePreview` i18n 文案中含 "Open in Draw" 字面

## 跨模块引用面（必须改）

| 文件 | 行 | 现状 |
|---|---|---|
| `middleware.ts` | 7, 17 | `/draw` matcher + 老 engine 参数 hard 404 |
| `app/page.tsx` | 46, 72 | 首页卡片 + 首页 nav |
| `diagram-sets/page.tsx` | 79, 84 | "新建空白图" 链接 + 注释提到 `/draw` 左栏 |
| `diagram-sets/_components/DiagramDetailDrawer.tsx` | 167 | hash 链接 `/draw#load-diagram=<uuid>` |
| `components/layout/top-navbar.tsx` | 52 | 顶栏第 7 项 |

## i18n 现状

| 键 | 现值 (en/zh) | 建议处理 |
|---|---|---|
| `layout.draw` | Draw / 绘图 | 改为 `layout.workbench` = Workbench/工作台 |
| `home.nav.draw` | Draw / 绘图 | 改为 `home.nav.workbench` = Workbench/工作台 |
| `home.module.draw.title` | Draw / 绘图 | 改为 `home.module.workbench.title` = Workbench/工作台 |
| `home.module.draw.desc` | "Draft Mermaid, PlantUML, ..." | 改文案，涵盖 draw + doc + code |
| `draw.loadedDiagram` 等 3 项 | "Loaded diagram: {name}" 等 | **保留**（这些是 draw 子模块内部 toast，未来 doc/code 也可独立各自命名空间） |
| `diagramSets.noInlinePreview` | "...Open in Draw to view." | 改为 "...Open in Workbench to view." |
| 新增 | — | `workbench.subtitle / tabOverview / tabDraw / tabDoc / tabCode / doc.{title,desc,comingSoon} / code.{title,desc,comingSoon}` |

## 需要你独立给出方案的内容

请你按以下章节回答（不超过 800 字也行，关键是把 trade-off 讲清楚）：

### 1. 路由与目录组织
- 目录结构最终长什么样？
- doc/code 占位页是真的 page.tsx 渲染 "Coming soon"，还是 Tab 禁用？
- `/workbench` 主页（layout 之外的 page.tsx）是 5 卡片总览还是直接 redirect 到 `/workbench/draw`？

### 2. layout.tsx 设计
- 是 Tab 顶栏（参考 tack）还是侧栏？
- 总览 Tab 留不留？
- DrawShell 已经占满全屏（左聊天 + 右画布 + 顶栏 + 浮窗），加 workbench layout 的 Tab 顶栏后会不会挤？层级如何处理？

### 3. 跨模块引用更新策略
- middleware.ts 处理：删除 matcher、还是改指 `/workbench/draw`？老 engine 参数兼容是否还有必要？
- DiagramDetailDrawer 的 hash 链接：直接改 `/workbench/draw#load-diagram=<uuid>`，还是改成命名常量？

### 4. i18n 键变更范围
- 哪些保留 `draw.*` 命名空间（draw 子模块内部 toast）
- 哪些必须改为 `workbench.*`
- 新增哪些键

### 5. 实施顺序与风险点
- 给 codex fast 模式的具体执行步骤（按 commit 粒度）
- 哪一步最可能踩坑？怎么验证？

### 6. 验证策略
- 自动验证：tsc / vitest / curl 路由矩阵
- 浏览器症状级：DrawShell 加载图集 hash 协议、Save/Export、AIChat 流式、Excalidraw/DrawIO iframe 等需重点回归的功能

### 7. 风险与替代方案
- 一句话给出你认为最大的风险
- 是否有比"全量 git mv"更安全的迁移路径（例如双轨并行一段时间）

---

请在不参考 claude 方案的前提下独立给出。
