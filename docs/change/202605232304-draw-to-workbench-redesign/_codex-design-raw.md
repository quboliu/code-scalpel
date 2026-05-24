Reading additional input from stdin...
OpenAI Codex v0.133.0
--------
workdir: /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
model: gpt-5.3-codex-spark
provider: openai
approval: never
sandbox: read-only
reasoning effort: high
reasoning summaries: none
session id: 019e5814-5809-7781-b92c-a4a526f07d0f
--------
user
请你阅读 docs/change/202605232304-draw-to-workbench-redesign/_design-brief.md 与 docs/change/202605232304-draw-to-workbench-redesign/02-current-state.md，按简报第 1-7 节独立给出方案。

要求：
1. 不要参考 claude 已有的方案（claude 还没写）
2. 不要修改任何代码，只输出文字方案
3. 按章节回答，800-1500 字范围
4. 对每个 trade-off 给出明确推荐 + 理由
5. 在第 5 节给出 codex fast 模式的具体执行步骤（按 commit 粒度划分）

输出到 stdout，由我落盘。
codex
我先快速读取你指定的两份文档（简报与现状分析），然后基于这两份材料给出 1-7 节的独立方案版本，按你要求给出每个 trade-off 的明确推荐与理由，并在第 5 节给出可按 commit 落地的 fast 模式执行步骤。
exec
/bin/bash -lc "cat docs/change/202605232304-draw-to-workbench-redesign/_design-brief.md && echo '---' && cat docs/change/202605232304-draw-to-workbench-redesign/02-current-state.md" in /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
 succeeded in 0ms:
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
---
# 02 - 现状分析

- Task ID: 202605232304-draw-to-workbench-redesign
- 日期：2026-05-23

数据来源：Explore subagent 全仓 grep + 文件清点（"非常彻底" 广度）。

## 一、/draw 模块文件结构

```text
web/app/src/app/(dashboard)/draw/
├── page.tsx                            16 行  路由入口；dynamic=force-dynamic
├── DrawShell.tsx                       224 行  核心容器：TopToolbar+ResizableShell+CanvasArea+FloatingSourcePanel
├── components/
│   ├── layout/
│   │   ├── ResizableShell.tsx          可调宽两栏壳
│   │   ├── TopToolbar.tsx              ~7KB  顶栏（引擎/主题/Source/Save/Export）
│   │   ├── CanvasArea.tsx              ~7KB  右栏画布区
│   │   ├── RightPanel.tsx              0.9KB 左栏壳（承 AIChat）
│   │   └── FloatingSourcePanel.tsx     ~3.5KB 浮窗源码编辑
│   ├── canvas/
│   │   ├── DrawIoCanvas.tsx            ~3.6KB iframe 双向绑定
│   │   └── ExcalidrawCanvas.tsx        ~9.1KB Excalidraw 实例
│   ├── chat/
│   │   ├── AIChat.tsx                  ~15.5KB 聊天主界面
│   │   ├── MentionInput.tsx            ~8.8KB @mention 输入
│   │   ├── AgentInspector.tsx          ~5KB  reasoning/tool_use 展开
│   │   └── AttachmentTabs.tsx          ~2.2KB 附件页签
│   ├── library/
│   │   ├── DiagramCard.tsx             ~14KB  grid/compact 双模式
│   │   └── TagFilter.tsx               ~2.3KB
│   ├── DiagramLibrary.tsx              161 行 三标签库 modal
│   ├── EngineSelector.tsx              38 行  引擎下拉
│   ├── PreviewPanel.tsx                286 行 各引擎预览
│   ├── CodeEditorPanel.tsx             63 行  Monaco 包装
│   ├── ExportMenu.tsx                  105 行 PNG/SVG/PDF
│   └── SaveAsDialog.tsx                143 行
├── hooks/
│   ├── useEngine.ts                    83 行
│   ├── useDrawProject.ts               150 行
│   ├── useDrawAgentChat.ts             302 行
│   ├── useDiagramSets.ts               167 行
│   ├── useLayoutPersistence.ts         95 行
│   └── useMentionCandidates.ts         125 行
└── lib/
    ├── engines/
    │   ├── registry.ts / types.ts
    │   ├── mermaid.ts / plantuml.ts / d2.ts / graphviz.ts
    │   ├── drawio.ts / excalidraw.ts / excalidraw-json.ts / excalidraw-serde.ts / excalidraw-arrows.ts
    │   ├── markmap.ts
    │   └── prompts.ts                  ~10KB  Agent 各阶段提示词
    ├── persistence.ts                  130 行 IndexedDB 项目存储
    ├── chat-history.ts                 68 行  IndexedDB 会话存储
    ├── types.ts                        60 行
    ├── templates.ts                    598 行 内置代码模板
    ├── export.ts                       135 行
    ├── layout-defaults.ts              32 行
    └── monaco-languages.ts             129 行
```

总计：约 46 个 TS/TSX 文件，~2870 行。

## 二、路由 / 导航 / i18n 引用面

### 2.1 路由 href 引用

| 文件 | 行号 | 当前 href |
|---|---|---|
| `web/app/src/components/layout/top-navbar.tsx` | 52 | `'/draw'`（顶部导航 navItems 第 7 项） |
| `web/app/src/app/page.tsx` | 46 | `'/draw'`（首页模块卡片） |
| `web/app/src/app/page.tsx` | 72 | `"/draw"`（首页顶栏 nav Link） |
| `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx` | 待 grep | 含 "Open in Draw" 链接 → `/draw#load-diagram=<uuid>` |

### 2.2 i18n 键引用

| 键 | EN | ZH | 消费方 |
|---|---|---|---|
| `layout.draw` | Draw | 绘图 | top-navbar |
| `home.nav.draw` | Draw | 绘图 | 首页 nav |
| `home.module.draw.title` | Draw | 绘图 | 首页卡片 |
| `home.module.draw.desc` | "Draft Mermaid, PlantUML, ..." | "在一个工作台里编写 ..." | 首页卡片 |
| `draw.loadedDiagram` | "Loaded diagram: {name}" | 已加载图集：{name} | DrawShell |
| `draw.emptyDiagram` | "Diagram is empty, cannot load" | 该图集为空，无法加载 | DrawShell |
| `draw.loadFailed` | "Failed to load diagram" | 加载图集失败 | DrawShell |
| `diagramSets.noInlinePreview` | "Engine ({engine}) has no inline preview. Open in Draw to view." | "该引擎（{engine}）暂无内嵌预览，请在 Draw 中打开查看" | diagram-sets 详情 |

### 2.3 跨模块代码引用（不通过 import）

| 文件 | 关系 |
|---|---|
| `diagram-sets/_components/DiagramDetailDrawer.tsx` | "Open in Draw" 按钮 + `#load-diagram=<uuid>` hash 协议 |
| `codesets/[id]/agent/run/[slug]/page.tsx` | 调 `api.diagramSets.list/versions`（与 draw 模块共用 API，不直接耦合 draw 代码） |

**结论**：draw 模块对外几乎零 import 耦合（仅 `@/lib/api` 与 `@/lib/i18n`），外部对 draw 的 import 也为零；耦合点全部经由 **URL/hash 协议** 或 **共用后端 API**。这对迁移非常友好。

### 2.4 后端 API

| 路径 | 角色 | 是否需改 |
|---|---|---|
| `api.diagramSets.*`（前端 client） | 图集 CRUD | ❌ 不动 |
| `/api/draw/render` server route | Mermaid/PlantUML/Graphviz SSR | ❌ 不动（稳定后端契约） |

## 三、tack 模板参考

```text
web/app/src/app/(dashboard)/tack/
├── layout.tsx     ← Tabs 容器（tabs 数组定义 6 项）
├── page.tsx       ← 总览（5 张子页卡片）
└── {tools,skills,workflows,memory,llm}/page.tsx
```

`tack/layout.tsx` 的 Tab 渲染模式可直接复用为 `workbench/layout.tsx`。

## 四、不存在但相关的命名

- `/workbench` —— 尚未存在（本任务创建）
- `/workbench/{doc,code}` —— 尚未存在（本任务建占位）
- `/tasks/generation` —— 已存在，是**观测面**（生成任务历史）；workbench 是**交互面**（创建/编辑）

## 五、已知问题与风险

- 46 文件大面积 git mv 容易遗漏 import 路径——但本仓 `@/*` 别名指向 `src/`，目录移动不影响别名 import
- `.next/types` 会缓存旧路由类型，tsc 第一次跑会报错（前次 tack 任务已遇到，需 `rm -rf .next/types/app/(dashboard)/draw`）
- DiagramLibrary modal 中的"打开图集"逻辑也走 hash 协议——必须同步更新跳转链接构造

## 六、命令记录摘要

详见 `commands.md`，本步骤仅做 Explore（read-only 摸底）。

codex
## 1. 路由与目录组织（按独立方案）

最终目录建议：
- `web/app/src/app/(dashboard)/workbench/layout.tsx`
- `web/app/src/app/(dashboard)/workbench/page.tsx`
- `web/app/src/app/(dashboard)/workbench/draw/page.tsx`（承载原 `draw/page.tsx` + `DrawShell` 及其子结构）
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`（Coming soon）
- `web/app/src/app/(dashboard)/workbench/code/page.tsx`（Coming soon）

我建议采用“目录级迁移而不是重写”：将 `draw/` 下的功能文件整体迁移到 `workbench/draw/`，保持内部引用稳定。

Trade-off 明确决策：
- **推荐：`/workbench` 做总览页（5 卡片）而非直接 redirect 到 `/workbench/draw`。**  
  理由：当前需求本身要求“建立壳 + 总览”，且新入口语义是“工作台集合”，总览页对后续 doc/code 更利于发现，且不会让未来占位页长期变成无法访问点。
- **doc/code 用真实 `page.tsx` 呈现 “Coming soon”**。  
  理由：Tab 不可点击也会降低可达性；真实页面可被书签/分享，便于后续逐步上线并留存路由一致性。
- 旧 `/draw` 不保留兼容入口（继续 404），与任务决断一致，减少“兼容债务”。

---

## 2. `layout.tsx` 设计

采用 `tack` 风格 Tabs 顶栏，且保留总览 Tab。

- `layout.tsx` 提供 `overview / draw / doc / code` 四个 tab；`overview` 与 `/workbench/page.tsx` 解耦，`draw` 对应 `/workbench/draw`。
- `DrawShell` 是“页面内全屏主承载”，因此在 `workbench layout` 中应只提供“外层导航壳 + 内容容器”，不再二次包裹强制居中卡片/固定宽高。
- 处理层级方式：顶层 Tabs 占固定高度，内容区使用 `flex-1 min-h-0` + `overflow-hidden`；`DrawShell` 内部仍可用 `h-full` 占满。

Trade-off 明确决策：
- **推荐：Tab 顶栏，不用侧栏。**  
  理由：与任务要求的交互一致、与现有 `tack` 设计可复用，且可快速对齐路由体验；侧栏对移动端会引入折叠和布局复杂度。
- **推荐：保留总览 Tab。**  
  理由：避免从入口一进来只有一个模块的感知单一化，同时满足“工作台是集合体”叙事；且后续扩容（新增 tools）只需加 tab，不改入口结构。
- **推荐：不隐藏 `DrawShell` 内部顶栏。**  
  理由：其内置 TopToolbar 是编辑行为核心，外层 Tab 只做模块切换；若隐藏会产生功能缺口。

---

## 3. 跨模块引用更新策略

`middleware.ts`：
- 删除 `/draw` 路由判断分支及旧 `engine` 参数硬跳逻辑。
- 仅保留对新入口路径的正常保护链路（若有鉴权/特征判断，应面向 `/workbench` 生效）。

Diagram 链接：
- `diagram-sets` 的 hash 链接与所有协议入口统一迁移为 `/workbench/draw#load-diagram=<uuid>`。
- 同步检查 `DiagramLibrary` modal 及其他图集跳转点，避免漏改。

Trade-off 明确决策：
- **推荐：直接字符串常量化（`routes/workbench.ts`）而非分散硬编码。**  
  理由：本次有 4+ 个 URL 引用改点，常量可统一替换未来路径，避免 hash 协议再散落到多个页面。  
  风险代价是额外文件与引用，但收益是可维护性显著更高。
- **推荐：不再保留老 `/draw` 引流逻辑。**  
  理由：清晰执行“路径迁移策略”避免双入口并存造成测试面扩张；且与现状约束“旧入口 404”一致。
  
---

## 4. i18n 键变更范围

保留（必须不动）：
- `draw.loadedDiagram`、`draw.emptyDiagram`、`draw.loadFailed`（Draw 内部 toast、无论入口如何，这些是子模块文案）。

迁移到 `workbench.*`：
- `layout.draw`、`home.nav.draw`、`home.module.draw.title`、`home.module.draw.desc` 全部改为 `workbench` 语义。
- `diagramSets.noInlinePreview` 改文案从 “Open in Draw” 到 “Open in Workbench”。

新增：
- `workbench.subtitle`
- `workbench.tabOverview`
- `workbench.tabDraw`
- `workbench.tabDoc`
- `workbench.tabCode`
- `workbench.doc.title`
- `workbench.doc.desc`
- `workbench.doc.comingSoon`
- `workbench.code.title`
- `workbench.code.desc`
- `workbench.code.comingSoon`

Trade-off 明确决策：
- **推荐：保留 draw.* 内部键，新增 workbench.* 作为对外命名。**  
  理由：最小破坏且便于回滚；外部展示与内部行为分域，避免 future doc/code 与工作台文案混淆。
- **推荐：`diagramSets.noInlinePreview` 同步改文案。**  
  理由：这条文案是跨模块入口提示，必须与入口名一致，不然会出现“路径不一致”的认知 bug。

---

## 5. 实施顺序（codex fast 模式，按 commit 粒度）

以下为建议的 5 个提交粒度：

1) `feat(workbench): scaffold workbench route shell and move draw files`  
- 建立目录、移动 `draw` 到 `workbench/draw`，先不改业务逻辑。  
- 关键风险：`.next/types/app/(dashboard)/draw` 残留导致类型问题；下一步处理。

2) `feat(workbench): add workbench tabs layout and overview page`  
- 新建 `workbench/layout.tsx`（Tabs）与 `workbench/page.tsx` 总览卡片。  
- 新增 `doc/page.tsx`、`code/page.tsx` 统一 Coming soon。

3) `feat(workbench): migrate navigation links to new route`  
- 更新 `top-navbar.tsx`、`app/page.tsx`、`diagram-sets` drawer/modal/hash 跳转。  
- 这一 commit 的主坑是漏改某个 hash 协议入口。

4) `feat(workbench): migrate i18n keys and new copy`  
- 外显文案切到 workbench 命名，补齐新 tab/doc/code 文案。  
- 保留 draw 内部 toast 键。

5) `fix(workbench): middleware alignment and cleanup`  
- 处理 `middleware.ts` 旧 /draw 分支、清理 stale route type 缓存指令、补上注释和兼容说明。  

第 3 步最容易踩坑：任何“非直接 import 的跳转点”都会被漏掉。  
验证方式：提交前做一次全局 URL 搜索（`/draw`、`load-diagram=`、`layout.draw` 等）确保无残留。

---

## 6. 验证策略

自动验证（优先）：
- `tsc`：确保路径重构后类型不跨层污染。
- `vitest`：覆盖关键 hooks/组件逻辑回归（至少 run 与 draw shell 相关 suite）。
- 路由冒烟：`curl -I /workbench`、`/workbench/draw`、`/workbench/doc`、`/workbench/code`、`/draw` 返回预期状态码（`/draw` 404）。

症状级浏览器验证（必须做）：
- `workbench/draw#load-diagram=<uuid>`：从 diagram detail 跳转并自动加载图集。
- Draw 主流程：新建/加载、保存（Save）、导出（Export）。
- AIChat 交互：消息流式返回是否正常显示。
- 渲染器链路：Excalidraw/DrawIO iframe 是否正常挂载与交互。
- Tab 切换：从 `/workbench/draw` 切到 `/workbench/doc` 再回到 draw，界面无异常堆叠，URL 与视图一致。

---

## 7. 风险与替代方案

最大风险（一句话）：  
**路由层级搬迁 + hash 协议分发是单点变更，会让已有外部链接、收藏和历史入口悄然失效，导致用户看似“页面可用”但入口体验断链。**

是否有比全量 `git mv` 更安全的路径：有，双轨并行（短期保留 `/draw` 再过渡到 `/workbench/draw`）。  
Trade-off 明确决策：
- **推荐：当前任务执行“单轨 + 明确 404”**（与既定策略一致）。  
  理由：能最快减少长期兼容债务与测试复杂度，利于验证路径清晰。  
- **替代方案（仅作应急）：保留 `/draw` 代理/重定向到 `/workbench/draw` 一段时间。**  
  理由：显著降低外部断链概率；但会推迟任务边界并与“硬切 404”策略冲突，需额外清理。
tokens used
17,593
## 1. 路由与目录组织（按独立方案）

最终目录建议：
- `web/app/src/app/(dashboard)/workbench/layout.tsx`
- `web/app/src/app/(dashboard)/workbench/page.tsx`
- `web/app/src/app/(dashboard)/workbench/draw/page.tsx`（承载原 `draw/page.tsx` + `DrawShell` 及其子结构）
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`（Coming soon）
- `web/app/src/app/(dashboard)/workbench/code/page.tsx`（Coming soon）

我建议采用“目录级迁移而不是重写”：将 `draw/` 下的功能文件整体迁移到 `workbench/draw/`，保持内部引用稳定。

Trade-off 明确决策：
- **推荐：`/workbench` 做总览页（5 卡片）而非直接 redirect 到 `/workbench/draw`。**  
  理由：当前需求本身要求“建立壳 + 总览”，且新入口语义是“工作台集合”，总览页对后续 doc/code 更利于发现，且不会让未来占位页长期变成无法访问点。
- **doc/code 用真实 `page.tsx` 呈现 “Coming soon”**。  
  理由：Tab 不可点击也会降低可达性；真实页面可被书签/分享，便于后续逐步上线并留存路由一致性。
- 旧 `/draw` 不保留兼容入口（继续 404），与任务决断一致，减少“兼容债务”。

---

## 2. `layout.tsx` 设计

采用 `tack` 风格 Tabs 顶栏，且保留总览 Tab。

- `layout.tsx` 提供 `overview / draw / doc / code` 四个 tab；`overview` 与 `/workbench/page.tsx` 解耦，`draw` 对应 `/workbench/draw`。
- `DrawShell` 是“页面内全屏主承载”，因此在 `workbench layout` 中应只提供“外层导航壳 + 内容容器”，不再二次包裹强制居中卡片/固定宽高。
- 处理层级方式：顶层 Tabs 占固定高度，内容区使用 `flex-1 min-h-0` + `overflow-hidden`；`DrawShell` 内部仍可用 `h-full` 占满。

Trade-off 明确决策：
- **推荐：Tab 顶栏，不用侧栏。**  
  理由：与任务要求的交互一致、与现有 `tack` 设计可复用，且可快速对齐路由体验；侧栏对移动端会引入折叠和布局复杂度。
- **推荐：保留总览 Tab。**  
  理由：避免从入口一进来只有一个模块的感知单一化，同时满足“工作台是集合体”叙事；且后续扩容（新增 tools）只需加 tab，不改入口结构。
- **推荐：不隐藏 `DrawShell` 内部顶栏。**  
  理由：其内置 TopToolbar 是编辑行为核心，外层 Tab 只做模块切换；若隐藏会产生功能缺口。

---

## 3. 跨模块引用更新策略

`middleware.ts`：
- 删除 `/draw` 路由判断分支及旧 `engine` 参数硬跳逻辑。
- 仅保留对新入口路径的正常保护链路（若有鉴权/特征判断，应面向 `/workbench` 生效）。

Diagram 链接：
- `diagram-sets` 的 hash 链接与所有协议入口统一迁移为 `/workbench/draw#load-diagram=<uuid>`。
- 同步检查 `DiagramLibrary` modal 及其他图集跳转点，避免漏改。

Trade-off 明确决策：
- **推荐：直接字符串常量化（`routes/workbench.ts`）而非分散硬编码。**  
  理由：本次有 4+ 个 URL 引用改点，常量可统一替换未来路径，避免 hash 协议再散落到多个页面。  
  风险代价是额外文件与引用，但收益是可维护性显著更高。
- **推荐：不再保留老 `/draw` 引流逻辑。**  
  理由：清晰执行“路径迁移策略”避免双入口并存造成测试面扩张；且与现状约束“旧入口 404”一致。
  
---

## 4. i18n 键变更范围

保留（必须不动）：
- `draw.loadedDiagram`、`draw.emptyDiagram`、`draw.loadFailed`（Draw 内部 toast、无论入口如何，这些是子模块文案）。

迁移到 `workbench.*`：
- `layout.draw`、`home.nav.draw`、`home.module.draw.title`、`home.module.draw.desc` 全部改为 `workbench` 语义。
- `diagramSets.noInlinePreview` 改文案从 “Open in Draw” 到 “Open in Workbench”。

新增：
- `workbench.subtitle`
- `workbench.tabOverview`
- `workbench.tabDraw`
- `workbench.tabDoc`
- `workbench.tabCode`
- `workbench.doc.title`
- `workbench.doc.desc`
- `workbench.doc.comingSoon`
- `workbench.code.title`
- `workbench.code.desc`
- `workbench.code.comingSoon`

Trade-off 明确决策：
- **推荐：保留 draw.* 内部键，新增 workbench.* 作为对外命名。**  
  理由：最小破坏且便于回滚；外部展示与内部行为分域，避免 future doc/code 与工作台文案混淆。
- **推荐：`diagramSets.noInlinePreview` 同步改文案。**  
  理由：这条文案是跨模块入口提示，必须与入口名一致，不然会出现“路径不一致”的认知 bug。

---

## 5. 实施顺序（codex fast 模式，按 commit 粒度）

以下为建议的 5 个提交粒度：

1) `feat(workbench): scaffold workbench route shell and move draw files`  
- 建立目录、移动 `draw` 到 `workbench/draw`，先不改业务逻辑。  
- 关键风险：`.next/types/app/(dashboard)/draw` 残留导致类型问题；下一步处理。

2) `feat(workbench): add workbench tabs layout and overview page`  
- 新建 `workbench/layout.tsx`（Tabs）与 `workbench/page.tsx` 总览卡片。  
- 新增 `doc/page.tsx`、`code/page.tsx` 统一 Coming soon。

3) `feat(workbench): migrate navigation links to new route`  
- 更新 `top-navbar.tsx`、`app/page.tsx`、`diagram-sets` drawer/modal/hash 跳转。  
- 这一 commit 的主坑是漏改某个 hash 协议入口。

4) `feat(workbench): migrate i18n keys and new copy`  
- 外显文案切到 workbench 命名，补齐新 tab/doc/code 文案。  
- 保留 draw 内部 toast 键。

5) `fix(workbench): middleware alignment and cleanup`  
- 处理 `middleware.ts` 旧 /draw 分支、清理 stale route type 缓存指令、补上注释和兼容说明。  

第 3 步最容易踩坑：任何“非直接 import 的跳转点”都会被漏掉。  
验证方式：提交前做一次全局 URL 搜索（`/draw`、`load-diagram=`、`layout.draw` 等）确保无残留。

---

## 6. 验证策略

自动验证（优先）：
- `tsc`：确保路径重构后类型不跨层污染。
- `vitest`：覆盖关键 hooks/组件逻辑回归（至少 run 与 draw shell 相关 suite）。
- 路由冒烟：`curl -I /workbench`、`/workbench/draw`、`/workbench/doc`、`/workbench/code`、`/draw` 返回预期状态码（`/draw` 404）。

症状级浏览器验证（必须做）：
- `workbench/draw#load-diagram=<uuid>`：从 diagram detail 跳转并自动加载图集。
- Draw 主流程：新建/加载、保存（Save）、导出（Export）。
- AIChat 交互：消息流式返回是否正常显示。
- 渲染器链路：Excalidraw/DrawIO iframe 是否正常挂载与交互。
- Tab 切换：从 `/workbench/draw` 切到 `/workbench/doc` 再回到 draw，界面无异常堆叠，URL 与视图一致。

---

## 7. 风险与替代方案

最大风险（一句话）：  
**路由层级搬迁 + hash 协议分发是单点变更，会让已有外部链接、收藏和历史入口悄然失效，导致用户看似“页面可用”但入口体验断链。**

是否有比全量 `git mv` 更安全的路径：有，双轨并行（短期保留 `/draw` 再过渡到 `/workbench/draw`）。  
Trade-off 明确决策：
- **推荐：当前任务执行“单轨 + 明确 404”**（与既定策略一致）。  
  理由：能最快减少长期兼容债务与测试复杂度，利于验证路径清晰。  
- **替代方案（仅作应急）：保留 `/draw` 代理/重定向到 `/workbench/draw` 一段时间。**  
  理由：显著降低外部断链概率；但会推迟任务边界并与“硬切 404”策略冲突，需额外清理。
