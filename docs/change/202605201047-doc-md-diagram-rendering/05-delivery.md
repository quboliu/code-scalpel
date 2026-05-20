# 交付总结与闭环

## 文档信息

- Task ID: 202605201047-doc-md-diagram-rendering
- 任务分级: A 级
- 日期: 2026-05-20

## 一、变更说明

### 改了什么

让文档集详情页 `/doc-collections/[documentId]` 的 markdown 正文，能把图表语言的 fenced code block
渲染成实际图形，与文本一起显示。支持 5 类图引擎：

- `mermaid`（流程图等）
- `markmap`（思维导图）
- `graphviz` / `dot`（DOT 图）
- `d2`（d2lang 图）
- `plantuml`（PlantUML 图）

非图表语言的普通代码块仍按代码源码显示。

### 为什么这么改

原阅读模式直接用 `ReactMarkdown` + `remark-gfm`，图表 fenced block 只会以源码文本展示。
通过给 `ReactMarkdown` 传自定义 `pre` 组件，识别 fenced block 的语言并分发到对应图渲染器，
实现「文本 + 图」混合渲染。

### 如何实现（关键决策）

- 复用仓库既有 `GraphRenderer` 组件（`components/graph-renderer/index.tsx`）渲染 mermaid / graphviz /
  d2 / plantuml 四引擎——它本就是「统一图渲染」组件，d2 / plantuml 走后端 `/render/d2`、`/render/plantuml`
  代理，与现网图谱模块一致，无需重复造轮子。
- markmap 是唯一缺口，新增轻量客户端组件 `MarkmapDiagram`，动态 import `markmap-lib` + `markmap-view`。
- 新增可复用 `MarkdownView` 组件，封装 `ReactMarkdown` + 自定义 `pre`，详情页阅读模式与右栏
  `DocSideModules` 预览统一改用它。

### 改动了哪些文件

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `web/app/src/components/doc-collection/MarkmapDiagram.tsx` | 新增 | markmap 思维导图客户端渲染组件 |
| `web/app/src/components/doc-collection/MarkdownView.tsx` | 新增 | 可复用 markdown 渲染组件，识别并渲染图表 fenced block |
| `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 修改 | 阅读模式改用 `MarkdownView` |
| `web/app/src/components/doc-collection/DocSideModules.tsx` | 修改 | 右栏预览改用 `MarkdownView` |
| `web/app/package.json` | 修改 | 新增 `markmap-lib`、`markmap-view` 依赖 |
| `web/app/package-lock.json` | 修改 | 锁定新依赖 |

### 配置 / 接口 / 数据变更

- 接口变更：无。复用既有后端 `POST /render/d2`、`POST /render/plantuml`，未新增 / 修改后端代码。
- 数据库变更：无。
- 配置 / 环境变量 / 部署脚本变更：无。
- 依赖变更：前端新增 `markmap-lib@^0.18.12`、`markmap-view@^0.18.12`。

### 共享文件改动说明（供主 agent 合并参考）

- `web/app/package.json`：仅在 dependencies 中新增 2 行（`markmap-lib`、`markmap-view`），插在 `lucide-react`
  与 `mermaid` 之间。无版本号改动、无脚本改动。
- `web/app/package-lock.json`：`npm install` 自动更新（新增 markmap 及其传递依赖）。
- 未改动 `i18n.tsx`、`api.ts`、`next.config.js`、`tailwind.config.js`。

### 回滚预案

- `git revert` 本任务 commit 即可完整回滚（新增组件文件随 commit 移除）。
- revert 后 `npm install` 会按回滚后的 lock 文件移除 markmap 依赖。
- 无数据 / 接口 / 配置变更，回滚无副作用。

### 已知限制

- d2 / plantuml 图依赖后端 `d2-renderer`、`plantuml-server` 容器；服务不可达时图块显示错误提示
  （已优雅降级，不崩页），但无法渲染。
- 图渲染为静态展示，不支持在文档内交互式编辑图表（编辑仍走 Monaco 源码编辑器，符合非目标）。
- markmap 容器固定高度 `h-80`；超大思维导图需在容器内缩放查看（markmap 自带 zoom/pan）。

## 二、闭环验收

### 需求是否完成

已完成。文档详情页阅读模式 markdown 正文可渲染 mermaid / markmap / graphviz(dot) / d2 / plantuml
五类图表 fenced block，普通代码块仍按源码显示，失败优雅降级。

### 验收项逐条核对

| 验收项 | 状态 | 证据 |
| --- | --- | --- |
| 1. mermaid 块渲染成图 | 通过 | `Pre` 分发 `GraphRenderer` engine=mermaid；构建通过 |
| 2. markmap 块渲染成思维导图 | 通过 | `Pre` 分发 `MarkmapDiagram`；markmap API 运行时校验通过 |
| 3. graphviz/dot 块渲染成图 | 通过 | `GRAPH_ENGINES` 含 `graphviz`、`dot` 两别名 → engine=graphviz |
| 4. d2 块渲染成图 | 通过 | `GraphRenderer` engine=d2 走后端 `/render/d2` |
| 5. plantuml 块渲染成图 | 通过 | `GraphRenderer` engine=plantuml 走后端 `/render/plantuml` |
| 6. 普通代码块仍按代码显示 | 通过 | 未命中图表语言时 `Pre` 回退标准 `<pre>` |
| 7. 渲染失败优雅降级，不崩页 | 通过 | GraphRenderer / MarkmapDiagram / Pre 三处降级覆盖 |
| 8. 文本/表格/内联代码渲染不受影响 | 通过 | 仍用 `ReactMarkdown` + `remarkGfm`，仅追加 `pre` 自定义 |
| 9. `npm install && npm run build` 通过 | 通过 | `✓ Compiled successfully`，29 页静态生成成功 |

### 验证证据

- `npm install`：通过，新增 markmap 依赖无错误。
- `npm run build`（`next build`，含全量 TypeScript + ESLint 检查）：通过，`/doc-collections/[documentId]`
  路由产物 11.4 kB，无类型 / lint 报错。
- markmap 运行时 API 校验：`Markmap`、`Transformer` 均为 `function`，与代码调用一致。
- 详见 `04-verification.md`。

### 遗留问题

- 无功能性遗留问题。
- 部署级 + 浏览器症状级冒烟验证未在本 worktree 执行（任务约束禁跑 docker compose），
  移交主 agent 集成后用 `04-verification.md` 中的样例 markdown 完成。

### 上线建议 / 是否可发布

- 代码已就绪，前端构建与类型检查通过。
- 按仓库调试纪律，本任务尚无「浏览器内 5 类图实际渲染成功」的症状级证据，
  故结论为「**代码已就绪，等待主 agent 集成后的浏览器症状级验证**」，验证通过后方可发布。

### 后续待办

- 主 agent 集成后：浏览器打开文档详情页，贴入 `04-verification.md` 样例 markdown，切阅读模式确认 5 类图渲染。
- 确认集成环境 `d2-renderer`、`plantuml-server` 容器可达。

## 三、集成注意事项（供主 agent）

- worktree 路径：`.claude/worktrees/agent-ada25866cd1958aa6`，分支 `worktree-agent-ada25866cd1958aa6`。
- 共享文件冲突风险：仅 `web/app/package.json`（新增 2 行依赖）与 `package-lock.json`。
  未碰 `i18n.tsx`、`api.ts`。其它 agent 若也改 package.json，合并时手动保留三方依赖即可。
- 合并后需在集成环境执行 `cd web/app && npm install` 拉取 markmap 依赖。
- 新增组件均在 `web/app/src/components/doc-collection/` 下，与其它 agent 任务目录无重叠。
