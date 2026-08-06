# 03 方案设计 —— Draw 模块 V2 重构（6 引擎统一）

## 文档信息

- Task ID: 202605170014-draw-v2-rebuild
- 任务等级: A 级
- 日期: 2026-05-17
- Worktree: `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/draw-rebuild`
- 分支: `feat/draw-rebuild`

---

## 一、设计原则

### 0. 【最重要】源码作为 Single Source of Truth

整个系统的核心范式：**每个引擎都有"源码"作为唯一真相，AI 和人在源码上协作迭代**。

- **源码就是真相**：每个图都有一份机器/人都能读写的源码
  - 代码型（Mermaid / PlantUML / Graphviz / D2）：原生就是文本 DSL
  - Excalidraw：JSON（`.excalidraw` 格式，`{ elements: [...], appState: {...} }`）
  - Draw.io：XML（`.drawio` 格式，`<mxGraphModel>...`）

- **AI 生成 → 源码**：LLM 输出的是源码（不是直接操控画布），经 postprocess 修复后写入 `source`

- **人改也是改源码**，两条路径：
  - **直接编辑**：Code Editor 编辑文本
  - **画布拖动**：拖一下 → 触发 `canvas.onChange(data)` → `adapter.serialize(data)` → 更新 `source`

- **画布和源码双向绑定**（核心交互）：
  - 拖动 / 改属性 → 画布 → onChange → 源码更新（不会触发画布重 mount，避免环路）
  - 编辑源码 → adapter.deserialize → 画布 setScene/setXml 同步更新
  - **任何一边的改动都立即反映到另一边**，源码永远是最新的"真相"

- **AI 增量迭代基于当前源码**：每次 chat 调用必须把 **当前最新 source**（含用户拖动 / 编辑后的状态）作为上下文喂给 LLM，system prompt 明确"基于当前源码做最小改动"。AI 不重生成全图，而是 diff 式修改。

- **历史 / diff**：源码是文本/JSON/XML，可以做版本对比，"AI 这次改了什么 / 我改了什么"清晰可见

这个范式直接决定下面所有的接口、UI、数据流设计。

### 其他原则

1. **物理隔离**（沿用 V2/Legacy 范式，已验证）：新代码全部在 `_v2/`，现有 `/draw` 整体移到 `_legacy/` 永久保留。`page.tsx` 做 dispatcher，URL `?engine=legacy` 回退。
2. **6 引擎统一抽象**：定义 `EngineAdapter` 接口（含序列化 / 反序列化），每种引擎一个实现，加引擎 = 加一个文件。
3. **保留差异化资产**：`/api/draw/mcp` 端点必须扩展支持全部 6 引擎；`ai-sdk` 抽象不丢；与 Code Scalpel 主应用的认证/路由/i18n 集成不变。
4. **非商用复用 smart-draw**（用户明确指示）：能直接搬就搬，搬不动再改。每段复用代码必须在文件头注明来源 + license + 提交 commit hash，便于后续追溯。
5. **License 风险标注**：smart-draw 是 PolyForm Noncommercial 1.0.0，本项目非商用所以可用。任何未来商用化前要法务复审。

---

## 二、复用策略（按 ai-draw-nexus / smart-draw 代码模块逐项）

| smart-draw 资产 | 我们的策略 | 备注 |
| --- | --- | --- |
| `lib/prompts/*.js`（各 engine system prompt） | **直接复用**（移植到 TypeScript） | 1.5 年沉淀的核心资产 |
| `lib/postprocess/fixJSON / fixUnclosed / optimizeArrows / determineEdges` | **直接复用**（移植到 TS） | JSON 修复算法 |
| Draw.io iframe embed + PostMessage 协议代码 | **直接复用** | 全块搬，按我们的 React 风格包一层 |
| `lib/indexeddb.js` 持久化 | **借鉴接口，适配数据模型** | 我们的 KGNode/Project 模型不同 |
| 20+ 图表类型模板（mmd/excalidraw/drawio 等代码片段） | **直接复用** | 全套搬过来 |
| `app/api/llm/stream/route.js` | **不复用**——我们走 ai-sdk | 架构选择，不是质量问题 |
| `useDrawioEngine / useExcalidrawEngine` hooks | **借鉴接口**，重新实现 | 适配我们的 `EngineAdapter` 抽象 |
| UI 组件（Radix + Tailwind） | **借鉴布局**，自己写 | 风格与 Code Scalpel 主应用统一 |
| docker-compose | **借鉴 Kroki 配置部分** | 接入到我们 root docker-compose |

每段复用的文件头注释模板：

```ts
/**
 * Adapted from smart-draw (https://github.com/liujuntao123/smart-draw)
 * Original file: lib/prompts/excalidraw.js
 * Original commit: <hash>
 * License: PolyForm Noncommercial 1.0.0 (non-commercial use only)
 * Modifications: ported to TypeScript, adapted for ai-sdk
 */
```

---

## 三、6 种引擎的技术分类与实现路径

每个引擎的**源码格式 + 双向绑定能力**是核心：

| 引擎 | 源码格式 | 渲染方式 | 双向绑定 | 关键库/服务 |
| --- | --- | --- | --- | --- |
| **Mermaid** | `.mmd` DSL（文本） | 客户端 SVG | 单向（源码 → 渲染） | `mermaid` npm |
| **PlantUML** | `.puml` DSL（文本） | 服务端 SVG（Kroki） | 单向 | Kroki 容器（必需） |
| **Graphviz** | `.dot` DSL（文本） | 客户端 SVG（WASM） | 单向 | `@hpcc-js/wasm-graphviz` |
| **D2** | `.d2` DSL（文本） | 客户端 SVG（WASM）/ Kroki | 单向 | `@terrastruct/d2` 或 Kroki |
| **Excalidraw** | **JSON**（`{ elements, appState }`） | 客户端 Canvas | **双向**：拖动 → JSON / 改 JSON → 画布 | `@excalidraw/excalidraw` |
| **Draw.io** | **XML**（`<mxGraphModel>...`） | iframe + PostMessage | **双向**：拖动 → XML / 改 XML → 画布 | `embed.diagrams.net` |

### 双向绑定的两种实现

**Excalidraw**（原生 React 组件，最干净）：
```ts
<Excalidraw
    initialData={adapter.deserialize(source)}                          // 源码 → 画布初始化
    onChange={(elements, appState) => {
        const newSource = JSON.stringify({ elements, appState }, null, 2)
        if (newSource !== source) setSource(newSource)                 // 画布 → 源码
    }}
    ref={apiRef}                                                       // 编辑源码后用 ref.updateScene() 同步回画布
/>
```

**Draw.io**（iframe PostMessage 协议）：
```ts
// 监听 iframe 消息
window.addEventListener('message', (e) => {
    if (e.origin !== 'https://embed.diagrams.net') return
    const msg = JSON.parse(e.data)
    if (msg.event === 'autosave' || msg.event === 'save') {
        setSource(msg.xml)                                             // 画布 → 源码
    }
})

// 编辑源码后推回 iframe
iframe.contentWindow?.postMessage(JSON.stringify({
    action: 'load',
    xml: source,
}), '*')                                                               // 源码 → 画布
```

**关键设计**：[Kroki](https://kroki.io)（MIT）是"代码 → 图"统一渲染服务，单 Docker 镜像支持 17+ 引擎。本任务用 Kroki **专门跑 PlantUML**（其他引擎能纯前端就纯前端，节省服务端资源）。

---

## 四、UI 范式（统一三栏：源码 + 主视图 + AI）

**所有引擎共用同一种三栏布局**——只是中间"主视图"按引擎类型切换（SVG 渲染 / Excalidraw 画布 / Draw.io iframe）。源码栏永远在，体现"源码是真相"的核心原则。

### 4.1 代码型引擎（Mermaid / Graphviz / D2 / PlantUML）

```
┌─────────────────────────────────────────────────────────┐
│ EngineSelector | Project | Toolbar | AI Toggle | Export │
├──────────────┬────────────────────┬─────────────────────┤
│              │                    │                     │
│ Monaco       │   SVG Preview      │   AI Chat           │
│ Editor       │   (只读，源码 →     │   (流式输出 + 当前   │
│              │    渲染)            │    源码作为上下文)    │
│ ← 源码        │                    │                     │
│   是真相      │                    │                     │
│              │                    │                     │
└──────────────┴────────────────────┴─────────────────────┘
```

### 4.2 画布型引擎（Excalidraw / Draw.io）

```
┌─────────────────────────────────────────────────────────┐
│ EngineSelector | Project | Toolbar | AI Toggle | Export │
├──────────────┬────────────────────┬─────────────────────┤
│              │                    │                     │
│ Monaco       │   Excalidraw 画布   │   AI Chat           │
│ Editor       │   / Draw.io iframe │                     │
│ (JSON / XML) │                    │                     │
│              │   ✓ 用户可拖动      │                     │
│ ✓ 可编辑      │   ✓ 拖动 ↔ 源码     │                     │
│   ↕ 双向同步  │      自动同步       │                     │
│              │                    │                     │
└──────────────┴────────────────────┴─────────────────────┘
```

**关键点**：
- 画布型引擎的"Monaco Editor"显示 JSON/XML，**默认折叠**到一个窄栏（可拖宽），不打扰拖动操作但随时可看可改
- 用户可以选择"画布优先工作流"（多看画布、偶尔看源码）或"源码优先工作流"（多看源码、画布只用来可视化检查）
- AI 永远基于源码迭代，跟用户在哪边操作无关

### 4.3 源码栏的折叠/展开

- **代码型引擎**：源码栏默认展开（占 30%），主要工作区
- **画布型引擎**：源码栏默认折叠成小条（占 5%，仅显示"📝 Source"），点开后展开到 30%
- 折叠时鼠标 hover 可预览前几行

### 4.3 Diagram Library（左侧抽屉）

20+ 图表类型分组：

- **流程类**：流程图 / 泳道图 / 活动图 / BPMN
- **UML**：类图 / 序列图 / 用例图 / 状态图 / 组件图 / 部署图
- **数据建模**：ER 图 / 数据流图
- **项目管理**：甘特图 / 思维导图 / 路线图
- **业务分析**：SWOT / 鱼骨图 / 矩阵图
- **架构**：C4 / 网络拓扑 / 微服务架构
- **其他**：饼图 / 时序图 / Git 流程

每个模板：`{ name, icon, applicableEngines, sampleCode, description }`。点击 → 切到对应引擎 + 注入模板代码。

### 4.4 AI Chat 范式

- 浮层抽屉（右侧），可隐藏
- 输入框 + 历史消息（流式渲染）
- 系统 prompt 按 `当前引擎 + 当前模板类型` 动态选择
- AI 输出代码会自动注入 Monaco editor（带高亮 diff）
- 工具调用：`generate_diagram` / `modify_diagram` / `explain_diagram`

---

## 五、目录结构

```
web/app/src/app/(dashboard)/draw/
├── page.tsx                          # 顶层 dispatcher (?engine=legacy → _legacy)
├── _v2/                              # 本次重构全部代码
│   ├── DrawV2Page.tsx                # 主入口
│   ├── components/
│   │   ├── EngineSelector.tsx        # 6 引擎切换 tab
│   │   ├── CodeEditor.tsx            # Monaco 包装，按 engine 切语法
│   │   ├── PreviewPanel.tsx          # 通用 SVG / canvas 容器
│   │   ├── AIChat.tsx                # 复用 ai-sdk + 多 engine system prompt
│   │   ├── DiagramLibrary.tsx        # 模板库抽屉
│   │   ├── ProjectSidebar.tsx        # IndexedDB 项目列表
│   │   ├── ExportMenu.tsx            # SVG/PNG/PDF
│   │   └── canvas/
│   │       ├── ExcalidrawCanvas.tsx  # Excalidraw 包装
│   │       └── DrawIoCanvas.tsx      # Draw.io iframe 包装
│   ├── lib/
│   │   ├── engines/
│   │   │   ├── types.ts              # EngineAdapter 接口
│   │   │   ├── registry.ts           # 6 个实现注册
│   │   │   ├── mermaid.ts
│   │   │   ├── graphviz.ts
│   │   │   ├── d2.ts
│   │   │   ├── plantuml.ts
│   │   │   ├── excalidraw.ts
│   │   │   └── drawio.ts
│   │   ├── kroki.ts                  # POST /api/draw/render 客户端包装
│   │   ├── templates/                # 20+ 图表模板（直接搬 smart-draw）
│   │   │   ├── flowchart.ts
│   │   │   ├── uml-class.ts
│   │   │   ├── er.ts
│   │   │   └── ...
│   │   ├── prompts/                  # 每 engine + 每图表类型 system prompt
│   │   │   ├── mermaid.ts            # 搬 smart-draw lib/prompts/mermaid.js
│   │   │   ├── excalidraw.ts         # 搬 smart-draw lib/prompts/excalidraw.js
│   │   │   └── ...
│   │   ├── postprocess/              # JSON 修复 / 箭头优化（搬 smart-draw）
│   │   │   ├── fixJSON.ts
│   │   │   ├── fixUnclosed.ts
│   │   │   ├── optimizeArrows.ts
│   │   │   └── determineEdges.ts
│   │   ├── ai-tools.ts               # tool calling：generate/modify/explain
│   │   ├── persistence.ts            # IndexedDB（项目/历史/自动保存）
│   │   └── export.ts                 # SVG → PNG (Canvas) → PDF (jsPDF)
│   └── hooks/
│       ├── useEngine.ts              # 当前 engine + EngineAdapter 实例
│       └── useDrawProject.ts         # 当前项目 state + IndexedDB sync
└── _legacy/                          # 现有 Draw 整体 mv 进来
    ├── DrawingWorkspace.tsx
    ├── canvas/ExcalidrawCanvas.tsx
    └── ...
```

### 服务端

```
web/app/src/app/api/draw/
├── chat/route.ts                     # 改造支持多 engine（system prompt 按 engine 选）
├── render/route.ts                   # 新增：Kroki proxy
└── mcp/route.ts                      # 改造：expose 6 engine 的 tool
```

### 基础设施

```
docker-compose.yml                    # 加 kroki 服务
└── services:
    └── kroki:
        image: yuzutech/kroki
        ports: ["8000:8000"]
        # 用 yuzutech/kroki 而非 kroki/kroki，前者更稳定
```

---

## 六、核心抽象：`EngineAdapter`

接口围绕**源码作为 Single Source of Truth**展开。所有引擎都对外暴露同一个抽象——"我的源码是什么格式、怎么从源码渲染、画布型怎么序列化/反序列化"。

```ts
// lib/engines/types.ts
export type EngineId = 'mermaid' | 'graphviz' | 'd2' | 'plantuml' | 'excalidraw' | 'drawio'

export type EngineKind = 'code' | 'canvas'

/** 源码格式描述。AI prompt 会用到。*/
export type SourceFormat =
    | 'mermaid' | 'plantuml' | 'dot' | 'd2'    // text DSL
    | 'json' | 'xml'                            // structured

export interface EngineAdapter {
    id: EngineId
    name: string                                                       // "Mermaid"
    kind: EngineKind                                                   // 'code' or 'canvas'

    // ── 源码相关（核心）──────────────────────────────────────
    sourceFormat: SourceFormat                                         // 'mermaid' / 'json' / 'xml' / ...
    monacoLanguage: string                                             // Monaco 语法高亮：'mermaid' / 'json' / 'xml' / ...
    defaultSource: string                                              // 新建项目的初始源码
    sourceContextLabel: string                                         // 喂 LLM 的标签："Current Mermaid code" / "Current Excalidraw scene (JSON)" / "Current Draw.io XML"

    /** 源码语法校验（可选）。返回 null 表示通过，否则返回错误信息列表。AI 可据此重试。*/
    validate?(source: string): { line: number; message: string }[] | null

    // ── 渲染（源码 → 可视化）─────────────────────────────────
    /** 客户端渲染：source → SVG string。code 型引擎实现 */
    renderClient?(source: string): Promise<string>
    /** 服务端渲染：走 /api/draw/render。如指定，回退优先级低于 renderClient */
    renderServer?: 'kroki'

    /** canvas 型引擎：直接挂载的画布组件，双向绑定 */
    CanvasComponent?: React.ComponentType<{
        /** 初始数据。从 source 反序列化得到 */
        initialData: unknown
        /** 画布操作后回调，返回最新画布 data。父层拿到后会序列化为 source */
        onChange: (data: unknown) => void
        /** 父层通过 ref 调用：用最新 source 反序列化后强制刷新画布（避免环路）*/
        apiRef?: React.MutableRefObject<{ updateFromSource: (source: string) => void } | null>
    }>

    // ── 序列化 / 反序列化（canvas 型必须实现）────────────────
    /** canvas data → source。Excalidraw: JSON.stringify({elements,appState})；Draw.io: XML string */
    serialize?(data: unknown): string
    /** source → canvas data。失败返回 null（保留旧画布） */
    deserialize?(source: string): unknown | null

    // ── 导出 ─────────────────────────────────────────────────
    export(source: string, format: 'svg' | 'png' | 'pdf'): Promise<Blob>

    // ── AI 集成元数据 ────────────────────────────────────────
    aiMeta: {
        /** 基础 system prompt（一般是"你是 XX 引擎的图表助手"），实际 prompt 拼接时还会加 currentSource */
        systemPrompt: string
        /** 该引擎支持的 diagram 类型，用于模板库 + AI prompt 细化 */
        supportedDiagramTypes: string[]                                // ['flowchart', 'er', ...]
        /** 后处理：LLM 原始输出 → 干净 source。例如 fixJSON / 去掉 markdown fence */
        postprocess?(raw: string): string
        /** 给 LLM 的"增量修改"提示模板 */
        modifyPromptTemplate: string                                   // e.g. "Modify the current {sourceFormat} code minimally to achieve: {userIntent}\n\nCurrent code:\n{currentSource}"
    }

    icon: React.ComponentType<{ className?: string }>
}
```

`lib/engines/registry.ts` 注册全部 6 个 adapter，按 `EngineId` 索引。

### 6.1 双向绑定的 React 实现模式（hook 层）

```ts
// hooks/useEngine.ts
export function useEngine(engineId: EngineId) {
    const adapter = engineRegistry[engineId]
    const [source, setSource] = useState(adapter.defaultSource)
    const canvasApiRef = useRef<{ updateFromSource: (s: string) => void } | null>(null)
    const lastSourceFromCanvasRef = useRef<string>('')

    // 源码变化 → 画布同步（仅 canvas 型，避免环路）
    useEffect(() => {
        if (adapter.kind !== 'canvas') return
        if (source === lastSourceFromCanvasRef.current) return        // 是画布自己改的，不回灌
        canvasApiRef.current?.updateFromSource(source)
    }, [source, adapter.kind])

    // 画布变化 → 源码同步
    const handleCanvasChange = useCallback((data: unknown) => {
        const newSource = adapter.serialize!(data)
        lastSourceFromCanvasRef.current = newSource                   // 标记"这次源码来自画布"
        if (newSource !== source) setSource(newSource)
    }, [adapter, source])

    return { source, setSource, handleCanvasChange, canvasApiRef, adapter }
}
```

---

## 七、数据流（围绕 source 单一真相）

整个系统所有流都汇聚到一个 React state：`source: string`。这是真相。任何修改都先写 source，渲染和画布都被动响应。

### 7.1 状态结构

```
useEngine 返回:
    source                       ← Single Source of Truth
    setSource(newSource)         ← 任何修改的唯一入口
    canvasApiRef                 ← 父层用它在 source 变化时通知画布
    handleCanvasChange(data)     ← 画布把变更推回 source 的入口
    adapter                      ← 当前引擎能力
```

### 7.2 写入 source 的四条路径

```
路径 A：用户在 Code Editor 编辑
    Monaco onChange(text) → setSource(text)

路径 B：用户在画布拖动 / 编辑
    Canvas onChange(data) → adapter.serialize(data) → setSource(serialized)
    （hook 内 mark lastSourceFromCanvas，避免触发画布回灌）

路径 C：AI 全量生成
    POST /api/draw/chat → SSE 流 → tool_call.generate_diagram(newSource)
      → adapter.aiMeta.postprocess(newSource) → setSource(clean)

路径 D：AI 增量改动
    用户在 AI Chat 说"把节点 A 改成圆形" / "加一条 A→B 的边"
      → POST /api/draw/chat { messages, engine, currentSource }
        ↑ 关键：当前 source 必须随请求带上
      → ai-sdk streamText with:
            system = adapter.aiMeta.systemPrompt
            user prompt = adapter.aiMeta.modifyPromptTemplate
              with { sourceFormat, userIntent, currentSource } 填充
      → LLM 输出修改后的 source
      → postprocess → setSource(...)
```

### 7.3 读取 source 触发的两条副作用

```
副作用 1：渲染（所有引擎）
    source 变化 → debounce 300ms
      → if (adapter.renderClient): adapter.renderClient(source) → svgString
        else if (adapter.renderServer === 'kroki'):
            POST /api/draw/render { engine, source, format: 'svg' }
              → server proxy → Kroki → svg
      → setPreviewSvg(svgString)

副作用 2：画布同步（仅 canvas 型，且非自身触发的变化）
    source 变化 + kind === 'canvas' + source !== lastSourceFromCanvas
      → canvasApiRef.current.updateFromSource(source)
        → 内部: adapter.deserialize(source) → Excalidraw.updateScene / drawioIframe.postMessage('load', xml)
```

### 7.4 完整闭环示意

```
                  ┌──────────────────────┐
                  │   source: string     │  ← Single Source of Truth
                  │   (in useEngine)     │
                  └──────────────────────┘
                       ↑              ↓
        ┌──────────────┼──────────────┼─────────────────┐
        │              │              │                 │
   [用户编辑]      [画布拖动]       [AI 生成/迭代]      [render]
   Monaco          Canvas           /api/draw/chat       ↓
   onChange        onChange         currentSource       SVG / 画布
                   ↓ serialize      做上下文             ↑ deserialize
                                                       （canvas 型）
```

### 7.5 MCP 端点（也是 source-centric）

```
外部 agent POST /api/draw/mcp:
{
    tool_name: 'modify_mermaid' | 'generate_mermaid' | 'modify_drawio' | ...,
    arguments: { user_intent: '...' },
    current_state?: { source: string, engine: EngineId }   ← 当前源码必须传
}
  → 路由到 engine adapter
  → 调 LLM with adapter.aiMeta.modifyPromptTemplate + currentSource
  → 返回 { source, svg? }                                    ← 永远以 source 为主要返回
```

---

## 七 bis、AI 协作迭代范式（核心交互）

源码作为真相 → AI 必须以**增量改源码**为主姿态，而不是"每次重新生成全图"。

### 7bis.1 两种 AI 行为

| 模式 | 触发 | LLM 输入 | LLM 输出 |
| --- | --- | --- | --- |
| **Generate**（全量） | 用户首次输入"画一个 XX" / 点模板库 | system + user intent | 完整 source |
| **Modify**（增量） | 已有 source，用户说"改一下" / "加一个" | system + currentSource + user intent + `modifyPromptTemplate` | 完整 source（含改动） |

**关键纪律**：哪怕是 modify，LLM 也输出完整 source（不输出 diff/patch），客户端用整体替换更新 state。
- 优点：实现简单，不用解析 diff
- 缺点：长 source token 多 → 用 prompt caching 抵消
- LLM 在 system prompt 中被要求："只改动用户要求的部分，其他保持不变"

### 7bis.2 修改 prompt template 示例（Mermaid）

```
adapter.aiMeta.modifyPromptTemplate = `
You are modifying an existing Mermaid diagram.

USER WANTS:
{userIntent}

CURRENT MERMAID CODE:
\`\`\`mermaid
{currentSource}
\`\`\`

INSTRUCTIONS:
- Output the ENTIRE updated Mermaid code, not a diff
- Modify ONLY what the user asked for; keep everything else identical (including node ids, styling, and ordering)
- Preserve user's manual edits visible in the current code
- Output ONLY the Mermaid code block, no explanation
`
```

### 7bis.3 用户拖动后的 AI 迭代闭环

```
1. AI 生成 → source v1（含 N 个节点 + 自动布局位置）
2. 用户在画布上把节点 A 拖到右下角 → source v2（A 的 x/y 变了）
3. 用户在 AI Chat 说："给 A 加一个子节点 A1"
4. /api/draw/chat 收到 currentSource = v2
5. LLM 输出 source v3：保留 v2 里 A 的新位置，新增 A1（用合理位置）
6. setSource(v3) → 画布 deserialize → 渲染：A 在用户拖的位置，A1 是新加的
```

这就是用户要的核心体验。

### 7bis.4 历史版本（Phase 4 实现）

- IndexedDB 项目结构里加 `history: { at, source, author: 'ai' | 'user' }[]`
- 每次 setSource 入栈（带 debounce）
- UI：右侧抽屉切到"历史"tab，可看 diff、回滚到任意版本
- AI 调用时可选择"基于历史某版本继续迭代"

---

## 八、阶段划分

### Phase 0：分析与设计 ✓ 当前

- 落盘 01/02/03 三文档
- 工期：1 天

### Phase 1：基础设施 + Mermaid（代码型）+ Excalidraw（画布型）端到端

**目标**：用最少两个引擎（一个代码型 + 一个画布型）跑通**源码作为真相 + 双向绑定 + AI 增量迭代**完整闭环。这是骨架的核心验证，不验通就不进 Phase 2。

- 新建 `_v2/` 目录
- 现有 `/draw` 整体移到 `_legacy/`，`page.tsx` 做 dispatcher
- 实现 `EngineAdapter` 接口 + `useEngine` hook（含双向绑定 + 防环路逻辑）+ registry
- 集成 Monaco editor + 三栏布局（源码 | 主视图 | AI Chat）
- 实现 Mermaid adapter（代码型）：source → SVG，AI 增量改源码
- 实现 Excalidraw adapter（画布型）：**双向绑定真正跑通** —— 拖动 → JSON / 改 JSON → 画布
- 实现基础 AI Chat（复用 ai-sdk）：generate + modify 两种模式都要工作
- chromium 端到端验证四个 case：
  1. 输入 mermaid code → 看到 SVG ✓
  2. AI 生成 → source 写入 + 渲染 ✓
  3. 用户拖 Excalidraw 节点 → JSON 同步更新（Monaco 里看得到） ✓
  4. **AI 增量改动闭环**：拖一下 → AI 说"加节点" → LLM 收到拖动后的 source → 输出新 source 保留拖动位置 ✓
- **工期：5-7 天**（比原估多 1-2 天，因为双向绑定 + 闭环验证）

### Phase 2：扩展前端引擎（剩下的 3 个 + Draw.io）

- Graphviz adapter（`@hpcc-js/wasm-graphviz`，WASM 懒加载）— 代码型
- D2 adapter（首选 `@terrastruct/d2` WASM，fallback Kroki）— 代码型
- Draw.io adapter（iframe embed + PostMessage 协议，**搬 smart-draw 代码**）— 画布型双向绑定
- 每个引擎独立 chromium 验证截图 + 双向绑定验证（画布型）
- **工期：5-7 天**

### Phase 3：Kroki 后端 + PlantUML

- docker-compose 加 `yuzutech/kroki` 容器
- 实现 `/api/draw/render` 路由：proxy 到 Kroki（带 cache）
- PlantUML adapter（纯 Kroki）
- 给 D2 也加 Kroki fallback（WASM 失败时）
- chromium 验证 PlantUML 端到端
- **工期：3-4 天**

### Phase 4：AI / 模板 / 项目管理

- **复用 smart-draw 资产**：
  - 移植 `lib/prompts/*.js` → `_v2/lib/prompts/*.ts`
  - 移植 `lib/postprocess/*` → `_v2/lib/postprocess/*`
  - 移植 20+ 图表类型模板
- 多 engine `AIChat` 完整实现
- IndexedDB 持久化 + Project Sidebar
- 导出 SVG/PNG/PDF（jsPDF + html-to-image）
- **工期：7-10 天**

### Phase 5：MCP 扩展 + 用户文档 + 闭环

- `/api/draw/mcp` 扩展到 6 引擎（每个 engine 一个 tool family）
- `docs/draw-user-guide.md` 中文用户文档
- 04-verification.md + 05-delivery.md
- chromium 全引擎冒烟
- 合并到主线
- **工期：3-5 天**

**总估**：约 22-31 工作日（4-6 周单人）

---

## 九、接口/数据结构变更

### 新增 API

| 路由 | 方法 | 用途 |
| --- | --- | --- |
| `/api/draw/render` | POST | Kroki proxy，body: `{ engine, code, format }`，返回二进制 SVG/PNG/PDF |
| `/api/draw/mcp` | POST（扩展） | 加 `generate_<engine>` / `modify_<engine>` 工具 |

### 改造 API

| 路由 | 变更 |
| --- | --- |
| `/api/draw/chat` | body 加 `engine: EngineId` 字段；system prompt 按 engine 选 |

### 新增数据结构（IndexedDB）

```ts
interface DrawProject {
    id: string
    name: string
    engine: EngineId
    code: string                                                       // for code engines
    canvasData?: unknown                                               // for canvas engines (Excalidraw/Drawio JSON)
    diagramType?: string                                               // 'flowchart' etc
    createdAt: number
    updatedAt: number
    history?: Array<{ at: number; code: string; canvasData?: unknown }>
}
```

### 环境变量新增

```
KROKI_BASE_URL=http://localhost:8000     # 默认本地 Docker；可指 https://kroki.io 公共
DRAW_AI_BASE_URL / DRAW_AI_API_KEY / DRAW_AI_MODEL   # 已有，沿用
```

---

## 十、兼容性影响

- 不影响 `/api/draw/mcp` 现有调用方（向后兼容：旧的 generic tool 保留，新 engine-specific tool 是叠加）
- `/api/draw/chat` 新增的 `engine` 字段默认 `excalidraw`（保持现有行为）
- `_legacy/` 永久保留：任何已 bookmark `/draw` 老路径 + `?engine=legacy` 都可访问

---

## 十一、回滚方案

### 整体回滚

- 删除 `_v2/` 目录 + revert `page.tsx` dispatcher → 整体回到 `_legacy/` 模式
- Kroki Docker 容器可以保留不用（资源消耗不大）

### Phase-level 回滚

每 Phase 一个独立 commit，可单独 revert。

### Kroki 容器问题

如果 Kroki 起不来，将 `KROKI_BASE_URL` 改为公共 `https://kroki.io`，应用层无需改动。

---

## 十二、验证方案

每 Phase 末必须做：

1. `next build` 通过
2. chromium 症状级验证：完整流程截图（输入 code / AI 生成 → 看到正确渲染图）
3. console 无 error（warning 可接受）
4. 落盘截图到对应 task 目录

最终 Phase 5 末做"全引擎冒烟"：
- 每个 engine 各画一张图 → 6 张截图
- AI Chat 各 engine 各生成一个图 → 6 张截图
- **双向绑定**：Excalidraw + Draw.io 各一次"拖动 → 看 source 更新"验证
- **AI 增量迭代闭环**：每个 canvas 引擎做一次"AI 生成 → 用户拖动 → AI 修改保留拖动结果"完整 case
- 项目保存 + 重新加载 → 验证 IndexedDB（source 持久化）
- MCP 端点 6 个 engine 的 tool 都 curl 一遍（验证 currentSource 上下文传递）

---

## 十三、风险与对策（汇总）

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| Kroki 容器资源占用 | 用户机器变慢 | docker profile 可选启动；`KROKI_BASE_URL` 可指公共 |
| Draw.io iframe 跨域 | 通信失败 / 安全 | 严格验证 PostMessage origin |
| WASM 体积（Graphviz/D2 各 ~5MB） | 首屏慢 | 动态 import，切到该 engine 时加载 |
| smart-draw prompt 质量未知 | AI 生成差 | 先按它的上线，对比效果 |
| smart-draw license（非商用） | 未来商用受限 | 文档标注；非商用现在不阻塞 |
| 6 引擎 + 多功能 → 工期失控 | 延期 | 分 5 Phase；Phase 1 优先骨架 |
| Next.js 14 vs 16 API 差异 | 搬代码报错 | case-by-case 适配，主要在 server component / router |

---

## 十四、本方案与"完全自研"对比

| 指标 | 复用 smart-draw（本方案） | 完全自研 |
| --- | --- | --- |
| 工期 | 4-6 周 | 8-12 周 |
| Prompt 质量 | 直接达到 smart-draw 水平 | 从零调优，初版差 |
| 后处理算法 | 直接达到 smart-draw 水平 | 自己写 + 大量 bug |
| License 灵活度 | 受 PolyForm Noncommercial 限制 | 完全自由 |
| 商用迁移成本 | 未来商用要重写部分代码或谈授权 | 无成本 |

结论：现在用复用方案。**未来商用化前必须做一次"代码 license 审查 + 高风险模块重写"工作量评估**。

---

## 十五、下一步

文档落盘完成后：

1. 你过一遍 03-design.md，标出要修订的地方
2. 同意后我立即开始 **Phase 1**：
   - 创建 `_v2/` 目录骨架
   - 把现有 `/draw` 整体 mv 到 `_legacy/`
   - 改造 `page.tsx` 做 dispatcher
   - 安装 Mermaid / Monaco 依赖
   - 实现 `EngineAdapter` 接口 + Mermaid adapter
   - chromium 验证端到端跑通
3. Phase 1 完成 commit + push 后继续 Phase 2
