# 方案设计

## 文档信息

- Task ID: 202605201047-draw-markmap-engine
- 日期: 2026-05-20

## 一、候选方案对比

### 关键决策点：markmap 如何接入「返回 SVG 字符串」的 renderClient 契约

markmap-view 的 `Markmap.create` 需要一个活的 DOM `<svg>` 来计算布局，不直接产出
SVG 字符串。三个候选：

**方案 A：markmap 作为 `code` 引擎，`renderClient` 内用离屏 SVG 渲染再序列化。**

- `renderClient(source)`：建一个离屏 `<svg>`（绝对定位移出视口、attach 到
  `document.body`）→ `Transformer.transform()` 拿数据 → `Markmap.create()` 渲染 →
  `await mm.fit()` 让布局收敛 → `XMLSerializer` 序列化 `<svg>` → `mm.destroy()` +
  移除离屏节点 → 返回 SVG 字符串。
- 优点：零改 PreviewPanel / CanvasArea / EngineAdapter 接口；与 mermaid/graphviz/d2
  完全同档；导出链路（export.ts 的 SVG→PNG→PDF）直接复用。
- 缺点：预览是静态 SVG，不保留 markmap 的折叠 / 缩放交互（但 PreviewPanel 本身有
  zoom，体验对齐其它 code 引擎）。

**方案 B：markmap 作为 `canvas` 引擎，写一个 MarkmapCanvas 组件，挂载 live SVG。**

- 优点：保留 markmap 原生折叠 / 平移 / 缩放交互。
- 缺点：需要新建 Canvas 组件 + `serialize` / `deserialize`；但 markmap 是 Markdown 单向
  渲染，折叠节点不会改源码，`serialize` 没有意义 —— 强行套 canvas 模型语义不自洽；
  改动面大、与「照搬现有引擎结构」的要求冲突。

**方案 C：服务端渲染（renderServer）。**

- markmap 没有官方服务端渲染服务；需要起 headless 浏览器，部署成本高，且任务明确
  「不引入服务端渲染依赖」。直接排除。

### 最终方案：方案 A

理由：

1. 完全符合任务要求「完全照搬现有引擎适配器的结构」「markmap 渲染走客户端库」。
2. 改动面最小、风险最低，不碰 EngineAdapter 接口、不碰 PreviewPanel / CanvasArea。
3. markmap 输入是 Markdown、是单向渲染，归 `code` 引擎语义自洽（与 mermaid mindmap 同理）。
4. 导出（SVG/PNG/PDF）自动复用 `lib/export.ts` 既有链路。
5. 交互上：静态 SVG + PreviewPanel 自带 zoom，与 mermaid/graphviz/d2/plantuml 体验一致。

代价（已在非目标里声明）：预览不保留 markmap 原生折叠交互。这是 `code` 引擎的统一取舍，
可接受。

## 二、依赖选型

- `markmap-lib`：用其 `Transformer`。导入走 `markmap-lib/no-plugins` 子路径，跳过
  katex / prismjs 插件，减小体积、避免无关重依赖。
- `markmap-view`：用其 `Markmap`。d3 由它自带。
- `markmap-common`：peer dependency，显式安装。

锁定版本（npm registry 当前 latest）：`markmap-lib@^0.18.12`、`markmap-view@^0.18.12`、
`markmap-common@^0.18.12`。三者同 minor，避免 API 漂移。

## 三、变更点清单

### 前端

1. **`lib/engines/types.ts`**
   - `EngineId` 联合类型追加 `'markmap'`。
   - `SourceFormat` 追加 `'markdown'`。

2. **`lib/engines/markmap.ts`（新建）**
   - `getMarkmapDeps()`：动态 import `markmap-lib/no-plugins` + `markmap-view`，
     懒加载 + 单例缓存 Transformer。
   - `renderClient(source)`：离屏 SVG 渲染 → 序列化（核心逻辑，见下「四」）。
   - `validate(source)`：判空。
   - `exportFn(source, 'svg')`：复用 `renderClient`。
   - `markmapAdapter: EngineAdapter`，`id: 'markmap'`、`kind: 'code'`、
     `sourceFormat: 'markdown'`、`monacoLanguage: 'markmap'`、
     图标用 lucide-react 的 `Workflow` 已被 drawio 占用，markmap 选 `BrainCircuit`
     （思维导图语义贴切，未与现有引擎重复）。

3. **`lib/engines/registry.ts`**
   - import `markmapAdapter`，注册进 `ENGINE_REGISTRY`（放在 d2 之后、excalidraw 之前，
     code 引擎聚在一起）。

4. **`lib/engines/prompts.ts`**
   - 新增 `MARKMAP: EnginePromptPack`，`postprocess` 用 `stripCodeFence('markdown')`。
   - 注册进 `ENGINE_PROMPTS`。

5. **`lib/monaco-languages.ts`**
   - `registerDrawLanguages` 内新增 `markmap` 语言 + Markdown 风格 Monarch tokenizer
     （标题、列表标记、强调、行内代码、链接）。

6. **`lib/templates.ts`**
   - 新增 1 条模板：`id: 'markmap'`、`name: '思维导图（markmap）'`、
     `category: '项目管理'`、`engine: 'markmap'`，代码为一段层级 Markdown。

7. **`web/app/package.json`**
   - `dependencies` 新增 `markmap-lib` / `markmap-view` / `markmap-common`。

8. **`web/app/next.config.js`**（按需）
   - 若 `next build` 因 markmap ESM 报错，追加 `transpilePackages`。先构建，不主动改。

### 后端

9. **`pkg/api/diagramset/dto.go`**
   - 第 28、50 行 `oneof` 追加 `markmap`。

10. **`pkg/agent/tools/drawtools/prompts.go`**
    - `SupportedEngines` 切片追加 `"markmap"`。
    - `EngineCheatsheet` switch 新增 `case "markmap"` → `cheatMarkmap` 常量。

11. **`pkg/diagramsets/tagger.go`**
    - `detectChartType` switch 新增 `case "markmap"` → 返回 `"mindmap"`。

12. **`pkg/diagramsets/style_features.go`**
    - `ExtractStyleFingerprint` switch 新增 `case "markmap"` → `markmapStyleFingerprint`
      （统计标题层级数、列表项数）。

### 测试（建议）

13. **`pkg/diagramsets/tagger_test.go` / `style_features_test.go`**
    - 各补 1 条 markmap case，保证 switch 分支被覆盖。

## 四、核心实现：markmap renderClient 离屏渲染

```text
async function renderClient(source):
  if source 为空 → throw Error('源码为空')
  deps = await getMarkmapDeps()            # 动态 import
  { root } = deps.transformer.transform(source)
  # 建离屏宿主
  host = document.createElement('div')
  host.style = 绝对定位 / left:-99999px / 固定宽高（如 1280x720，给 markmap 一个视口）
  document.body.appendChild(host)
  svgEl = document.createElementNS(SVG_NS, 'svg')
  svgEl 设宽高占满 host
  host.appendChild(svgEl)
  try:
    mm = deps.Markmap.create(svgEl, { autoFit:false, duration:0 }, root)
    await mm.fit()                          # 让布局收敛、写入 viewBox/transform
    svgString = new XMLSerializer().serializeToString(svgEl)
    mm.destroy()
    return svgString
  finally:
    host.remove()                           # 必清理，避免 DOM 泄漏
```

要点：

- `duration: 0` 关 d3 过渡动画，避免序列化时布局还在 transition 中。
- `autoFit: false` + 手动 `await fit()`：`fit()` 是 Promise，await 它保证 viewBox /
  group transform 已落到 DOM 再序列化。
- markmap 把样式写进 `<svg>` 内的 `<style>` 节点（`embedGlobalCSS` 默认 true），
  序列化出的 SVG 自带样式，PreviewPanel `dangerouslySetInnerHTML` 注入后样式生效。
- 序列化前给 `<svg>` 补 `xmlns`，保证脱离上下文后仍是合法独立 SVG（导出 / PNG 转换需要）。
- 全程在 `renderClient` 内（`'use client'` 文件），SSR 不会执行；任何异常向上抛，
  PreviewPanel 既有 try/catch 统一降级为错误提示。

## 五、接口 / 数据结构 / 配置变更

- 前端 `EngineId` 联合类型 + 1 个新增；`SourceFormat` +1。属于内部类型扩展，无破坏性。
- 后端 `CreateDiagramSetRequest.Engine` / `SearchDiagramSetRequest.Engine` 的
  `oneof` 校验**放宽**（多接受一个合法值），对既有 6 引擎调用零影响，向后兼容。
- 无数据库结构变更（`DiagramSet.Engine` 本来就是 string 列）。
- 无生产配置 / 部署脚本变更。
- 因此本任务定级 **A 级**，非 P 级：`oneof` 放宽不属于「公共接口破坏性变更」。

## 六、兼容性影响

- 对现有 6 引擎：零影响。registry 是追加，prompts / templates / monaco 都是追加分支。
- 对后端：`oneof` 放宽是向后兼容；新增 switch 分支不影响既有 case。
- 对已入库的 diagram set：不影响（engine 列已有数据原样保留）。

## 七、回滚方案

本任务无数据 / 配置 / 部署变更，回滚 = 纯代码回退：

1. `git revert <commit>` 即可整体回退本任务 commit。
2. 回退后需 `cd web/app && npm install` 让 `package.json` / lock 文件回到旧状态。
3. 已用 markmap 引擎创建的 diagram set（若有）回退后后端 `oneof` 会拒绝其更新请求 —— 但
   本任务尚未上线、无存量 markmap 数据，回滚无数据风险。

## 八、验证方案

- 后端：`go build ./...`、`go vet ./...`、`go test ./pkg/diagramsets/...`。
- 前端：`cd web/app && npm install && npm run build`（next build 含全量 TS 类型检查 +
  ESLint）。
- 部署级冒烟（EngineSelector 选中、预览渲染、模板注入、导出、错误降级）由主 agent
  集成后在浏览器统一做 —— 本任务 04-verification.md 注明「部署级验证待集成」。
