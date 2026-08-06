# 现状分析：Draw 模块 excalidraw 引擎与参考仓库

## 文档信息

- Task ID: 202605200255-draw-excalidraw-overhaul
- 日期: 2026-05-20

## 一、参考仓库研读结论（smart-excalidraw-next）

克隆地址：`https://github.com/liujuntao123/smart-excalidraw-next`，MIT 协议。
技术栈：Next.js 16 + React 19 + `@excalidraw/excalidraw@^0.18.0`（与本项目同版本）。

### 1.1 它的数据流

```text
用户输入 + chartType
  → /api/generate（SSE 流式）
  → lib/prompts.js：SYSTEM_PROMPT + USER_PROMPT_TEMPLATE(input, chartType)
  → LLM 产出 ExcalidrawElementSkeleton 数组 JSON
  → 前端 postProcessExcalidrawCode：去 fence + repairJsonClosure + fixUnescapedQuotes
  → optimizeExcalidrawCode：重算箭头几何
  → safeParseJsonWithRepair → elements 数组
  → components/ExcalidrawCanvas.jsx：convertToExcalidrawElements(elements) → <Excalidraw>
```

### 1.2 它强在哪（值得借鉴）

1. **箭头优化算法（lib/optimizeArrows.js，约 200 行）** —— README 称「独创连接算法」。
   核心：对每个 `arrow`/`line`，若 start/end 都通过 id 绑定到形状，则：
   - `determineEdges`：按两个形状的相对位置（中心点 dx/dy + 边到边距离比较）判定
     起点该从哪条边出（left/right/top/bottom）、终点该从哪条边进。
   - `getEdgeCenter`：取该边的中心点坐标。
   - 用起点边中心覆盖 `arrow.x/y`，用终点边中心减起点算出 `arrow.width/height`。
   - 兜底：`arrow`/`line` 的 width 为 0 时改成 1（excalidraw 渲染 bug 规避）。
   这是「图表看起来专业」的关键 —— 箭头不再凭 LLM 瞎算几何，而是吸附到形状边缘中心。

2. **分图表类型的视觉规范提示词（lib/prompts.js）** —— `CHART_VISUAL_SPECS` 给 22 种
   图表类型（流程图 / 思维导图 / 时序图 / ER / 架构图 / 泳道图 / SWOT …）各写一段
   形状约定 + 布局 + 配色规范；`USER_PROMPT_TEMPLATE` 按 chartType 注入对应规范，
   chartType=auto 时给一份「图表类型选择指南」让 LLM 自己挑。SYSTEM_PROMPT 还完整
   描述了 ExcalidrawElementSkeleton 的属性表 + 9 个高质量用例。

3. **JSON 闭合修复（lib/json-repair.js）** —— `repairJsonClosure`：去 fence、提取首个
   JSON 块、用栈补齐未闭合的 `"` / `]` / `}`、修正 `["k":1]→[{"k":1}]`、去尾逗号；
   `safeParseJsonWithRepair` 在 `JSON.parse` 失败时回退到修复版本。配合 `fixUnescapedQuotes`
   修复字符串值里未转义的引号。

### 1.3 它和我们不兼容的地方（不可全量接入）

- 它是**独立单页 App**：只有 excalidraw 一个引擎，没有引擎注册表抽象。
- 它的 LLM 调用在前端 `lib/llm-client.js` + Next.js route，直接读 localStorage 配置 /
  环境变量访问密码，**无鉴权**。本项目走 Go 后端 `pkg/api/drawchat` + JWT Bearer。
- 它的 UI（Chat / ConfigModal / HistoryModal / 三栏布局）是自成体系的一套，本项目
  Draw 模块已有完整的 `DrawShell` + `useEngine` + `useDrawAgentChat` + 6 引擎 UI。
- 结论：**全量接入不可行**（会推翻本项目多引擎架构与鉴权链路），应采取
  「吸收关键能力」方案 —— 把箭头优化算法、图表视觉规范、JSON 容错三项能力按本项目
  代码风格重写并接入。

## 二、本项目 excalidraw 现状

### 2.1 关键文件与职责

| 文件 | 职责 |
| --- | --- |
| `web/.../draw/components/canvas/ExcalidrawCanvas.tsx` | excalidraw 画布封装：动态 import `@excalidraw/excalidraw`，`normalizeElements` 用 `convertToExcalidrawElements` / `restoreElements` 规整，ResizeObserver 处理尺寸 |
| `web/.../draw/lib/engines/excalidraw-serde.ts` | source(JSON) ↔ 画布数据 serde；`toExcalidrawSkeleton` 把 LLM 简化元素规整为骨架格式 |
| `web/.../draw/lib/engines/excalidraw.ts` | 引擎适配器（注册到 ENGINE_REGISTRY） |
| `web/.../draw/lib/engines/prompts.ts` | 6 引擎客户端提示词，含 `EXCALIDRAW` pack |
| `pkg/agent/tools/drawtools/prompts.go` | 后端给 LLM 的 cheatsheet，含 `cheatExcalidraw` |
| `pkg/api/drawchat/service.go` | drawchat SSE 服务：拼 system+user prompt → `provider.Complete` → 拆源码/散文 → SSE |
| `pkg/agent/tools/drawtools/generate_source.go` | DrawAgent 工具链里的源码生成工具 |

### 2.2 当前数据流

```text
用户输入 → useDrawAgentChat.send → POST /api/v1/draw-agent/chat
  → drawchat/service.go：system = PromptCommon + EngineCheatsheet("excalidraw")
                          user   = chart_type? + message + 当前 source?
  → provider.Complete（单次非流式）
  → splitSourceAndProse 抽 ```excalidraw 块
  → SSE source.delta / source.final
  → 前端 useDrawAgentChat.applyEvent → onSourceDelta → useEngine.setSource
  → useEngine effect → canvasApiRef.updateFromSource(source)
  → ExcalidrawCanvas.updateFromSource → deserializeExcalidraw → normalizeElements
      → toExcalidrawSkeleton → convertToExcalidrawElements → updateScene
```

### 2.3 已知问题（一手观测）

实测 `curl POST /api/v1/draw-agent/chat {"engine":"excalidraw","message":"画一个用户登录流程图"}`，
LLM 产出的 `source.final` 如下（节选箭头部分）：

```json
{"type":"arrow","x":260,"y":80,"width":0,"height":40,"start":{"id":"start"},"end":{"id":"input"}},
{"type":"arrow","x":340,"y":280,"width":60,"height":100,"start":{"id":"check"},"end":{"id":"fail"}}
```

问题：
- **箭头几何由 LLM 手算，不可靠。** 上例第一个箭头 `width:0`，excalidraw 渲染时线段
  退化；第二个箭头 `x:340,y:280,width:60,height:100` —— start 形状 `check`
  (x:180,y:230,w:160,h:100，右边中心 = 340,280)、end 形状 `fail`
  (x:400,y:380,w:120,h:60，左边中心 = 400,410)。LLM 给的 width/height 是
  60/100，正确值应是 60/130。LLM 经常算错，导致箭头不贴边、穿插、缝隙。
- **cheatExcalidraw 速查过简。** 仅 16 行，没有按图表类型的视觉规范，没有 skeleton
  完整属性表，生成质量随机。
- **前端 JSON 容错弱。** `deserializeExcalidraw` 直接 `JSON.parse`，LLM 偶发未闭合
  JSON / 多余 fence / 未转义引号时返回 null → 整张图丢失。
- **chart_type 链路断头。** 后端 `Request.ChartType` 字段存在、`service.go` 会拼进
  prompt，但前端 `useDrawAgentChat` / `SubmitPayload` 根本不发 chart_type，
  且后端 cheatsheet 里没有 chart_type 对应的视觉规范可用 —— 即使发了也没效果。

### 2.4 上游/下游与受影响面

- 上游：`useDrawAgentChat`（SSE 客户端）、`drawchat/service.go`（拼 prompt）。
- 下游：`ExcalidrawCanvas`（渲染）、`convertToExcalidrawElements`（官方转换）。
- 横切：`prompts.go` 的 `EngineCheatsheet` 被 `service.go` 和 `generate_source.go`
  两处共用 —— 改 `cheatExcalidraw` 两处都受益。
- `excalidraw-serde.ts` 的 `toExcalidrawSkeleton` 被 `ExcalidrawCanvas.normalizeElements`
  调用，是接入箭头优化的天然切入点。

### 2.5 关键约束（来自既有代码注释）

- 箭头优化必须在 `convertToExcalidrawElements` **之前**做（骨架格式上算几何最简单）。
- `updateScene` 不像 `initialData` 会内部 restore —— 元素必须先补全。`normalizeElements`
  已处理这点（task 202605200237）。
- excalidraw `arrow`/`line` 元素 width=0 时渲染异常，必须改成 1。
- source serde 要求键序稳定、空白固定，避免无意义抖动触发回环（`useEngine` 防环依赖此）。
