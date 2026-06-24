# 现状分析

## 文档信息

- Task ID: 202605201047-draw-markmap-engine
- 日期: 2026-05-20

## 一、引擎适配器架构

`/draw` 模块的引擎能力全部由「引擎适配器」抽象统一，核心文件在
`web/app/src/app/(dashboard)/draw/lib/engines/`：

- `types.ts`：定义 `EngineId` 联合类型、`EngineKind`（`code` / `canvas`）、
  `SourceFormat`、`EngineAdapter` 接口、`EngineAiMeta` 接口。
- `registry.ts`：`ENGINE_REGISTRY` 把 6 个 adapter 按显示顺序注册成对象；
  导出 `RegisteredEngineId`、`REGISTERED_ENGINE_IDS`、`getEngine()`、`DEFAULT_ENGINE_ID`。
- `mermaid.ts` / `graphviz.ts` / `d2.ts`：`code` 型，客户端渲染（`renderClient`），
  库都是动态 import 懒加载。
- `plantuml.ts`：`code` 型，服务端渲染（`renderServer: 'plantuml-server'`），无 `renderClient`。
- `excalidraw.ts` / `drawio.ts`：`canvas` 型，带 `CanvasComponent` / `serialize` / `deserialize`。
- `prompts.ts`：每个引擎一个 `EnginePromptPack`（systemPrompt / modifyPromptTemplate /
  postprocess / supportedDiagramTypes），前端 adapter 与服务端 `/api/draw/chat` 共用。

### EngineAdapter 接口关键字段

```text
id / name / kind          —— 标识与分类
sourceFormat              —— 源码格式枚举（mermaid/plantuml/dot/d2/json/xml）
monacoLanguage            —— Monaco 编辑器语言 id
defaultSource             —— 切到该引擎时填入编辑器的默认代码
sourceContextLabel        —— 给 AI 的源码上下文标签
validate?(source)         —— 轻量校验（多数引擎只判空）
renderClient?(source)     —— 客户端渲染，返回 SVG 字符串
renderServer?             —— 服务端渲染 marker
CanvasComponent?          —— canvas 型才有
serialize? / deserialize? —— canvas 型才有
export(source, format)    —— 导出 Blob
aiMeta                    —— AI 元数据（从 prompts.ts 取）
icon                      —— lucide-react 图标组件
```

## 二、渲染调用链

`PreviewPanel.tsx`（`components/PreviewPanel.tsx`）是 `code` 型引擎的预览栏：

1. `useEffect` 监听 `adapter` / `source` 变化，300ms 防抖。
2. 若 `adapter.renderClient` 存在 → `await adapter.renderClient(source)` 拿 SVG 字符串。
3. 否则若 `adapter.renderServer` 存在 → POST `/api/draw/render`。
4. 渲染结果经 `normalizeSvg()` 删 width/height/preserveAspectRatio，注入 DOM。
5. 任意异常被 try/catch 捕获 → `setError()` → 面板显示错误文案，不崩。

`CanvasArea.tsx` 据 `adapter.kind` 二选一：`canvas` 走 `CanvasComponent`，否则走 `PreviewPanel`。

结论：markmap 归类为 `code` 引擎、实现 `renderClient` 返回 SVG 字符串，即可零改动复用
PreviewPanel / CanvasArea 的全部链路（渲染、防抖、错误降级、缩放）。

## 三、关键现状：markmap 渲染模型与现有 code 引擎的差异

现有 `code` 引擎的 `renderClient` 都能直接产出 SVG 字符串：

- mermaid：`mermaid.render(id, source)` → `{ svg }`。
- graphviz：`gv.layout(source, 'svg', 'dot')` → SVG 字符串。
- d2：`d2.render(diagram)` → SVG 字符串。

markmap 不同。它分两步：

1. `markmap-lib` 的 `Transformer.transform(markdown)` → `{ root }`（思维导图数据树）。
2. `markmap-view` 的 `Markmap.create(svgEl, opts, data)` —— 把数据**渲染进一个 DOM `<svg>`
   元素**，用 d3 计算布局，并通过 `getBBox()` 测量文本尺寸。它不直接返回 SVG 字符串。

`Markmap.create` 第一参数签名为 `string | SVGElement | ID3SVGElement`。文本测量
（`getBBox`）要求 SVG 在「活的 DOM」里。因此 markmap 适配器需要：在浏览器里建一个离屏
（绝对定位、移出视口）`<svg>`，调 `Markmap.create` 渲染，`await fit()` 让布局收敛，
再用 `XMLSerializer` 把 `<svg>` 序列化成字符串返回，最后清理离屏节点。

这样 `renderClient(): Promise<string>` 契约不变，PreviewPanel 完全无感。

## 四、依赖现状

`web/app/package.json` 现有相关依赖：

- `mermaid ^11.13.0`
- `@terrastruct/d2 ^0.1.33`
- `@hpcc-js/wasm-graphviz ^1.21.5`

markmap 全家桶（npm registry 当前最新 0.18.12）：

- `markmap-lib`：依赖 katex / highlight.js / prismjs / markdown-it 等。提供
  `./no-plugins` 子路径导出（`index.no-plugins.mjs`），跳过 katex/prism 插件，
  `Transformer` API 不变。
- `markmap-view`：依赖 d3 ^7（自带，不需单独装）。
- `markmap-common`：是前两者的 peer dependency，必须显式安装。

`web/app/next.config.js` 现有 `transpilePackages: ['@excalidraw/excalidraw',
'@excalidraw/mermaid-to-excalidraw', '@terrastruct/d2']` 与 `@terrastruct/d2` 的
webpack alias。markmap 是否需要进 transpilePackages，由首次 `next build` 结果决定。

## 五、Monaco 语言现状

`lib/monaco-languages.ts` 的 `registerDrawLanguages(monaco)` 已为 mermaid / dot / d2 /
plantuml 注册 Monarch tokenizer。`CodeEditorPanel.tsx` 在 `beforeMount` 调用它。
markmap 源码是 Markdown，Monaco 内置 `markdown` 语言已足够；但为与现有引擎风格一致、
保证 `monacoLanguage` 字段有一个明确 id，新增一个 `markmap` 语言 id（基于 Markdown
关键 token 的 Monarch 规则：标题 `#`、列表 `-`、强调、行内代码、链接）。

## 六、模板现状

`lib/templates.ts` 的 `TEMPLATES` 数组每条是「类别 + 引擎 + 起始代码」。已有一条
`id: 'mindmap'`（思维导图，引擎 mermaid）。本任务新增 markmap 引擎的模板，放在
`项目管理` 类别（与现有 mindmap 同类），不与现有 mermaid mindmap 冲突（id 唯一即可）。

## 七、后端引擎枚举现状

后端有 4 处硬编码了「6 引擎」枚举，新增 markmap 必须同步，否则后端会拒绝 markmap 的
diagram set 入库 / DrawAgent 不认 markmap：

1. `pkg/api/diagramset/dto.go` 第 28、50 行：`binding:"...oneof=mermaid plantuml
   graphviz d2 excalidraw drawio"`。
2. `pkg/agent/tools/drawtools/prompts.go`：`SupportedEngines` 切片、`EngineCheatsheet`
   的 switch。
3. `pkg/diagramsets/tagger.go`：`detectChartType` 的 switch（给 markmap 一个 chart-type tag）。
4. `pkg/diagramsets/style_features.go`：`ExtractStyleFingerprint` 的 switch（给 markmap
   一个 style fingerprint）。

对应有测试文件 `pkg/diagramsets/tagger_test.go` / `style_features_test.go`，新增 case
非强制（现有测试不会因为多一个 switch 分支而失败），但建议补。

## 八、已知问题 / 注意点

- `EngineId` 是字面量联合类型，`registry.ts` 用 `satisfies Partial<Record<EngineId,
  EngineAdapter>>` 约束，新增引擎必须先在 `types.ts` 的 `EngineId` 加 `'markmap'`，
  否则 registry 类型报错。
- `templates.ts` 的 `engine` 字段类型是 `RegisteredEngineId`，markmap 注册进 registry
  后该类型自动包含 `markmap`。
- `prompts.ts` 的 `ENGINE_PROMPTS` 是 `Partial<Record<EngineId, EnginePromptPack>>`，
  markmap 适配器用 `ENGINE_PROMPTS.markmap!` 取。
