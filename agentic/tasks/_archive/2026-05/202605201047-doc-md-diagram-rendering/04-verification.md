# 部署与验证

## 文档信息

- Task ID: 202605201047-doc-md-diagram-rendering
- 日期: 2026-05-20

## 验证范围说明

- 本任务仅前端改动，无后端代码变更，故不需要 `go build` / `go vet`。
- 按任务约束，禁止运行任何 `docker compose` 命令；部署级与浏览器冒烟由主 agent 在集成后统一执行。
- 本文档给出可在隔离 worktree 完成的验证：依赖安装、`next build` 全量类型检查、代码审查论证、样例 markdown。

## 构建 / 编译检查

### 前端依赖安装

- 命令：`cd web/app && npm install`
- 结果：通过。新增 `markmap-lib@0.18.12`、`markmap-view@0.18.12` 及其传递依赖（d3、markdown-it 等），
  共 `added 1279 packages`，无安装错误。
- `npm install` 后 `package-lock.json` 已更新（随 commit 一并提交）。

### 前端构建（全量类型检查）

- 命令：`cd web/app && npm run build`
- 结果：通过。
  - `✓ Compiled successfully`
  - `✓ Generating static pages (29/29)`
  - `/doc-collections/[documentId]` 路由产物 11.4 kB（First Load 206 kB），无类型错误、无 ESLint 报错。
  - `next build` 内置 ESLint 与 TypeScript 全量检查均通过。

### 运行时校验

- `node -e "require('markmap-view').Markmap"` → `function`
- `node -e "require('markmap-lib').Transformer"` → `function`
- 确认 markmap 两个包导出的 API（`Markmap.create`、`new Transformer().transform`）与代码调用一致。

## 单元测试

- 本任务为 UI 渲染组件，渲染逻辑依赖浏览器真实 DOM（mermaid / viz WASM / markmap d3）。
- 未新增 vitest 单测：渲染正确性靠 `next build` 类型检查 + 代码审查 + 浏览器冒烟（主 agent 集成时）共同保证。
- 既有测试套件不受影响（未改动被测代码）。

## 核心场景代码审查论证

### 图表语言识别与分发

`MarkdownView.tsx` 的 `Pre` 组件在 `<pre>` 层拦截 fenced code block：

- `getLanguage(className)` 用 `/language-([\w-]+)/` 从 `<code class="language-xxx">` 解析语言并转小写。
- `GRAPH_ENGINES` 映射：`mermaid→mermaid`、`graphviz→graphviz`、`dot→graphviz`、`d2→d2`、`plantuml→plantuml`。
- `markmap` 单独分支走 `MarkmapDiagram`。
- 命中图表语言 → 返回图组件（不包 `<pre>`，避免 `<svg>` 非法嵌套于 `<pre>`）。
- 未命中（普通语言或无语言）→ 返回标准 `<pre>{children}</pre>`，行为与原 `ReactMarkdown` 一致。

### 五类图表引擎覆盖

| 语言标识 | 渲染路径 | 依赖 |
| --- | --- | --- |
| `mermaid` | `GraphRenderer` engine=mermaid | 客户端 `mermaid` |
| `graphviz` / `dot` | `GraphRenderer` engine=graphviz | 客户端 `@viz-js/viz` WASM |
| `d2` | `GraphRenderer` engine=d2 | 后端 `POST /render/d2` 代理 d2-renderer |
| `plantuml` | `GraphRenderer` engine=plantuml | 后端 `POST /render/plantuml` 代理 plantuml-server |
| `markmap` | `MarkmapDiagram` | 客户端 `markmap-lib` + `markmap-view` |

`GraphRenderer` 为仓库既有组件（`components/graph-renderer/index.tsx`），mermaid / graphviz / d2 / plantuml
四引擎渲染逻辑直接复用，未重复实现。

### 失败降级路径

- `GraphRenderer`：内置 `error` state，fetch / 渲染抛错时渲染 `text-destructive` 错误文本，不向上抛。
- `MarkmapDiagram`：`try/catch` 包住动态 import + `transform` + `Markmap.create`，失败渲染
  「思维导图渲染失败：<msg>」+ 原始源码 `<pre>`。
- `Pre`：language 无法解析或为未知语言时一律回退普通代码块。
- 各图块为独立 React 子树，单个图出错不影响同页其它内容，不会整页崩溃。

### SSR 兼容

- `MarkdownView`、`MarkmapDiagram` 均带 `'use client'`。
- `MarkmapDiagram` 对 `markmap-lib` / `markmap-view` 用 `await import()` 动态加载，仅在 `useEffect`
  （浏览器执行阶段）触发，不进 SSR 路径、不进首屏 bundle。
- `GraphRenderer` 本身为 `'use client'` 且内部动态 import mermaid / viz。
- `next build` 静态生成 29 页全部通过，证明无 SSR 阶段引用浏览器 API 的问题。

### 不破坏既有渲染

- `MarkdownView` 仍用 `ReactMarkdown` + `remarkGfm`，仅追加 `components={{ pre: Pre }}`。
- 文本、标题、列表、表格、内联代码（`<code>` 无 `language-` 前缀，不经 `Pre`）渲染逻辑不变。
- 普通代码块经 `Pre` 回退到标准 `<pre>`，与改动前一致。
- prose typography 样式经 `className` 透传，外观不变。

## 样例 markdown（供集成时浏览器冒烟）

将下面内容贴入任一文档的 markdown，切到「阅读」模式应看到：5 张图正常渲染、普通代码块仍为源码、文本/表格正常。

````markdown
# 图表渲染验证样例

普通段落文本。下面是表格，应正常渲染：

| 引擎 | 类型 |
| --- | --- |
| mermaid | 流程图 |
| markmap | 思维导图 |

## mermaid 流程图

```mermaid
flowchart TD
    A[开始] --> B{判断}
    B -->|是| C[执行]
    B -->|否| D[结束]
    C --> D
```

## markmap 思维导图

```markmap
# 根节点
## 分支一
- 叶子 A
- 叶子 B
## 分支二
- 叶子 C
```

## graphviz / dot

```dot
digraph G {
    rankdir=LR
    Start -> Process -> End
}
```

## d2（依赖后端 d2-renderer）

```d2
start: 开始
end: 结束
start -> end: 流程
```

## plantuml（依赖后端 plantuml-server）

```plantuml
@startuml
Alice -> Bob: 请求
Bob --> Alice: 响应
@enduml
```

## 普通代码块（不渲染成图）

```go
func main() {
    fmt.Println("hello")
}
```

内联代码 `like this` 也应保持原样。
````

## 部署步骤记录

- 本任务无独立部署步骤。集成后随 web 前端正常构建发布即可。
- d2 / plantuml 图依赖后端容器 `d2-renderer`、`plantuml-server` 正常运行——这两个服务为既有部署组件，
  本任务未改动其配置。

## 实际验证结果汇总

| 验证项 | 方式 | 结果 |
| --- | --- | --- |
| 依赖安装 | `npm install` | 通过 |
| 前端构建 + 类型检查 | `npm run build`（`next build`） | 通过，29 页静态生成成功 |
| markmap API 一致性 | `node -e require(...)` | 通过 |
| 图表语言识别分发 | 代码审查 | 5 类引擎分支齐全，普通代码块正确回退 |
| 失败降级 | 代码审查 | GraphRenderer / MarkmapDiagram / Pre 三处降级覆盖 |
| SSR 兼容 | 代码审查 + 构建 | 动态 import，静态生成通过 |
| 不破坏既有渲染 | 代码审查 | 文本/表格/内联代码/普通代码块行为不变 |

## 待办（移交主 agent）

- 部署级验证：集成后在浏览器打开 `/doc-collections/[documentId]`，贴入上方样例 markdown，
  切「阅读」模式确认 5 类图均渲染、普通代码块仍为源码。
- d2 / plantuml 需确认 `d2-renderer`、`plantuml-server` 容器在集成环境可达。

## 七、集成阶段验证（主 agent 于 2026-05-20 补充）

三任务并行完成后由主 agent 合并到 main 并统一构建部署：

- 合并：三分支 cherry-pick 至 main（线性历史）。集成时发现宿主机 npm 11 重生成
  `package-lock.json` 误升级 `sass` 并引入 `@parcel/watcher`，导致 Docker 内
  node:18 `npm ci` 报 EBADPLATFORM。已修复：恢复旧 lock，仅在 node:18 环境补入
  markmap 三个包，lock 与构建环境一致。
- 构建：后端 `go build ./...` + `go vet ./...` 通过；前端 Docker `npm ci` +
  `next build` 通过；server / worker / frontend 三镜像构建成功并部署。
- 冒烟：`/doc-collections/[documentId]` 详情页 HTTP 200；后端图渲染代理
  `/render/d2`、`/render/plantuml` 均返回 `<svg>`（d2 / plantuml 渲染链路打通）。
- 待用户浏览器确认：mermaid / markmap / graphviz 客户端库的实际渲染效果。
