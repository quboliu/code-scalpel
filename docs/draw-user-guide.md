# Draw V2 用户文档

> **新加坡中文** · Code Scalpel 内的 6 引擎统一绘图模块。
> 入口：`/draw`（自动用 V2）；旧版回退：`/draw?engine=legacy`

## 1. 一图速览

```
┌────────────┬──────────────────────────────────────────────────────────────┐
│ 项目侧栏    │ EngineSelector │ 模板库 │            导出 │ /draw V2 · ENG  │
│ (220px)    ├──────────────────────────────────────────────────────────────┤
│            │                │                  │                          │
│ 项目 (N)   │   源码          │   预览 / 画布     │      AI Chat            │
│ + 新建按钮  │   (Monaco)     │                  │                          │
│            │   30%          │   ~42%           │      28%                 │
│ 项目卡片    │                │                  │                          │
│ ... 双击改名│                │                  │                          │
└────────────┴────────────────┴──────────────────┴──────────────────────────┘
```

四栏布局：
- **项目侧栏**：所有项目列表（IndexedDB 持久化），点切换、+ 新建、双击改名、hover 出现 🗑 删除
- **源码栏 (Monaco)**：所有数据的"真相"。你写的、画布拖的、AI 改的，最终都汇聚到这里
- **主视图**：代码型引擎显示 SVG 预览；画布型引擎显示交互画布（Excalidraw / Draw.io）
- **AI Chat**：用自然语言增量改源码

---

## 2. 6 个引擎

| 引擎 | 类型 | 适合场景 | 渲染方式 |
| --- | --- | --- | --- |
| **Mermaid** | 代码型 | 流程/时序/类/ER/甘特/思维导图（GitHub README 标配） | 客户端 `mermaid` npm |
| **PlantUML** | 代码型 | UML 全家桶（序列/类/用例/活动/组件） | 服务端 `plantuml-server` :8180 |
| **Graphviz** | 代码型 | 任意有向图/网络拓扑/SWOT 矩阵 | 客户端 `@hpcc-js/wasm-graphviz` (WASM) |
| **D2** | 代码型 | 现代风简洁图，shape 丰富 | 客户端 `@terrastruct/d2` (WASM + Worker) |
| **Excalidraw** | 画布型 | 手绘风白板，自由布局 | 客户端 + JSON 双向绑定 |
| **Draw.io** | 画布型 | 专业流程图/网络图，资产丰富 | iframe + `embed.diagrams.net` + PostMessage 双向绑定 |

切引擎：顶栏 EngineSelector tab 直接点。**切引擎会重置源码为该引擎的 defaultSource**（除非通过模板库带模板切）。

---

## 3. 核心范式：源码是 Single Source of Truth

整个 V2 围绕一句话设计：**每个图都有一份机器/人都能读写的源码；AI 和人在源码上协作迭代**。

- 代码型（Mermaid/PlantUML/Graphviz/D2）：原生就是文本 DSL
- Excalidraw：JSON（`{ elements, appState }`）
- Draw.io：XML（`<mxGraphModel>...`）

**任何修改都写 source**，画布和预览都被动响应：

| 改动来源 | 数据流 |
| --- | --- |
| Monaco 里编辑 | `setSource(text)` 直接更新 |
| 画布里拖动/改属性 | `canvas.onChange(data) → adapter.serialize(data) → setSource(...)` |
| AI Chat 增量生成 | `LLM 输出 → postprocess → setSource(...)` |
| 加载历史项目 | `loadProject(engine, source)` 原子设置 |

**双向绑定**（仅画布型）：
- source 变 → 画布通过 `apiRef.updateFromSource(source)` 自动同步
- 防环路：`lastSourceFromCanvasRef` 记录"画布刚序列化产生的 source"，避免回灌

---

## 4. AI Chat 增量改源码

右侧 AIChat 面板：

- **空 source + 描述** → AI generate 模式（从零生成）
- **有 source + 描述** → AI modify 模式（基于当前 source 增量改）

请求体：
```json
{
    "engine": "mermaid",
    "currentSource": "<当前完整源码或空>",
    "userMessage": "再加一个圆形节点"
}
```

服务端按 engine 选 prompt pack（systemPrompt + modifyPromptTemplate），通过 SSE 流式返回，前端边收边显示。完整接收后：
1. `postprocess`：去 markdown 围栏（```mermaid 等）
2. JSON/XML 结构修复：`fixUnclosedJSON / fixUnclosedXML` 处理 LLM 截断
3. `setSource(clean)` 写回源码 → 画布 / 预览自动重渲染

**关键纪律**：LLM 永远输出完整 source（不是 diff）；客户端整体替换。
- 优点：实现简单，长 source 用 prompt caching 抵消 token
- 系统 prompt 明确："Modify ONLY what user asked; preserve everything else, especially user's manual edits like positions"

**消息操作**：
- 用户消息 hover → ✏️ 编辑重发
- AI 消息（最后一条）→ 🔄 regenerate（按上一条 user 重发）
- Cmd/Ctrl + Enter 发送

**AI 模型**：当前接 DeepSeek (`deepseek-chat`)，通过 `DRAW_AI_*` env 配置。要切到其他 OpenAI-compatible endpoint（如 packycode/Claude）改 env 即可。

---

## 5. 模板库（23 个起始模板）

顶栏「模板库 (23)」按钮 → dialog 显示 7 大分类：

| 分类 | 数量 | 包含 |
| --- | --- | --- |
| 流程类 | 4 | 流程图 / 泳道图 / 活动图 / 数据流图 |
| UML | 5 | 类图 / 时序 / 状态机 / 用例 / 组件 |
| 数据建模 | 1 | ER 图 |
| 项目管理 | 3 | 甘特 / 思维导图 / 时间线 |
| 业务分析 | 3 | SWOT / 鱼骨 / 决策矩阵 |
| 架构 | 3 | C4 / 微服务 / 网络拓扑 |
| 其他 | 4 | 饼图 / 用户旅程 / Git 流程 / 自由白板 |

点击卡片：
1. （如必要）切到模板指定的引擎
2. 注入起始代码到当前项目
3. 关闭 dialog；预览自动渲染

---

## 6. 项目持久化（IndexedDB）

**自动保存**：source 或 engine 变化 → 1s debounce → 写入 IndexedDB `projects` store + `history` 一条记录。无需点保存。

**项目操作**（左侧 ProjectSidebar）：
- `+` 新建：用当前 engine + source 创建项目
- 单击：切到该项目（同时切 engine + source，原子操作不竞态）
- 双击名字：行内重命名
- hover → 🗑：删除（带确认）

**IndexedDB schema**：
```
db: 'draw-v2'
├─ projects (keyPath 'id'): { id, name, engine, source, createdAt, updatedAt }
└─ history  (keyPath 'id', index 'byProject'):
            { id, projectId, at, source, author }
```

数据完全在浏览器本地，不上传后端。

---

## 7. 导出 SVG / PNG / PDF

顶栏「导出」按钮 → 选格式：

| 格式 | 实现 |
| --- | --- |
| SVG | `adapter.export(source, 'svg')` 直接产出 |
| PNG | SVG → `<canvas>` (`Image.onload` + `ctx.drawImage`) → `toBlob('image/png')`，2x DPR |
| PDF | PNG → `jsPDF.addImage`（A4 居中适配，等比缩放） |

**例外**：
- **Draw.io** 暂不接入统一导出 —— 用画布内置 File → Export 菜单（drawio 原生支持 SVG/PNG/PDF/HTML/XML 全格式）

---

## 8. Monaco 语法高亮

Monaco 默认没有 mermaid/dot/d2/plantuml 的语法。V2 在 `beforeMount` 注入 4 个 Monarch tokenizer（极简：keyword / comment / string / operator），让源码不再全黑。

不追求完整 LSP（光标处补全 / 错误诊断）；要做需引入 Monarch 之上的 LSP server（Phase 6+ 规划）。

---

## 9. MCP 集成（外部 agent 调用）

`/api/draw/mcp` 端点供其他 MCP-aware agent（如 Claude Desktop / 自建工具链）调用。

**GET /api/draw/mcp** —— 列出 23 个 tool schema（18 V2 + 5 legacy）。

V2 tools 按 6 engine × 3 verb 组织：
- `draw_v2_generate_<engine>(intent)` —— 从描述生成完整 source
- `draw_v2_modify_<engine>(current_source, intent)` —— 增量改
- `draw_v2_explain_<engine>(source)` —— 自然语言解释

引擎 ∈ { `mermaid`, `plantuml`, `graphviz`, `d2`, `excalidraw`, `drawio` }

**POST /api/draw/mcp** —— 执行：
```json
{
  "tool_name": "draw_v2_generate_mermaid",
  "arguments": { "intent": "登录→验证→主页流程" }
}
```

返回：
```json
{
  "content": [{
    "type": "text",
    "text": "{\"engine\":\"mermaid\",\"verb\":\"generate\",\"source\":\"flowchart LR\\nA[登录] --> B[验证] --> C[主页]\",\"length\":50}"
  }]
}
```

外部 agent 拿到 `source` 后可：
- 自己调 `/api/draw/render` 拿 SVG
- 或扔回 `/api/draw/mcp draw_v2_explain_*` 让 LLM 解释
- 或塞进 `/draw` UI 让用户继续编辑

---

## 10. 服务端渲染代理 `/api/draw/render`

PlantUML 是 6 引擎里唯一无法纯浏览器跑的（Java 实现 + 体积大）。`/api/draw/render` 是其代理：

```bash
POST /api/draw/render
{ "engine": "plantuml", "source": "@startuml\nA->B: hi\n@enduml", "format": "svg" }
↓
fetch ${PLANTUML_BASE_URL}/svg with Content-Type: text/plain; charset=UTF-8
↓
返回 image/svg+xml 二进制 + X-Render-Cache: hit/miss
```

**进程内 LRU 缓存**：50 条 / 5 分钟 TTL；同 `(engine, source)` SHA-256 hash 共享。

**配置**：
- `PLANTUML_BASE_URL`（默认 `http://localhost:8180`）

---

## 11. 环境变量速查

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DRAW_AI_BASE_URL` | `https://api.openai.com` | LLM 端点（OpenAI-compatible） |
| `DRAW_AI_API_KEY` | （空） | LLM API key |
| `DRAW_AI_MODEL` | `gpt-4o-mini` | 模型名 |
| `PLANTUML_BASE_URL` | `http://localhost:8180` | PlantUML 服务端 |
| `EMBEDDING_PROVIDER` | `openai` | Embedding provider 标识（语义保留） |
| `EMBEDDING_BASE_URL` | `https://api.openai.com/v1` | Embedding 端点，须含 `/v1`，embedder 内部拼 `/embeddings` |
| `EMBEDDING_API_KEY` | （空） | Embedding key |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding 模型名 |
| `EMBEDDING_DIMENSIONS` | `1536` | 向量维度（同时控制 pgvector 列宽，启动期自动 ALTER） |

凭证安全：**不要 cat 整个文件当 key**——`code-scalpel/.api_key` 是 `<provider>=<value>` 多行格式：
```bash
DRAW_AI_API_KEY="$(awk -F= '$1==\"DEEPSEEK\" {print $2}' .api_key | tr -d '\r\n ')"
```

### Embedding provider 切换速查

`EMBEDDING_DIMENSIONS` 与 provider 主流模型对照（换 provider 时必须同步改）：

| Provider | EMBEDDING_BASE_URL | EMBEDDING_MODEL | EMBEDDING_DIMENSIONS |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `text-embedding-3-small` | `1536` |
| 硅基流动 SiliconFlow | `https://api.siliconflow.cn/v1` | `BAAI/bge-m3` | `1024` |
| 智谱 BigModel | `https://open.bigmodel.cn/api/paas/v4` | `embedding-3` | `2048` |
| 通义 DashScope | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `text-embedding-v3` | `1024` |

切换流程：

1. 改 `EMBEDDING_*` 全套 env（或 `.api_key` 里 `EMBEDDING=` / `EMBEDDING_BASE=` 行）
2. 重启 server：启动期 `ensureVectorDim` 会把 `diagram_embeddings.vector` 列宽自动 ALTER 到新 dim（仅当表为空时；非空表会 fatal 退出，需先 `TRUNCATE diagram_embeddings` 或 dump 备份）
3. 把现存 `diagram_index_jobs` 重置为 pending：`UPDATE diagram_index_jobs SET status='pending', completed_at=NULL, attempts=0`
4. runner 自动重跑，30s 内 6 条 builtin embedding 应当全部成功

启动日志会打印 `Vector column dim aligned, from=<旧>, to=<新>`（首次切换）或 `already aligned`（无变化）。`EMBEDDING_DIMENSIONS` 超出 `[1, 16000]` 时 server 启动 fatal。

---

## 12. 已知限制 / 路线图

| 限制 | 当前 | 计划 |
| --- | --- | --- |
| Draw.io 必须外网 | 加载 embed.diagrams.net | Phase 6 self-host drawio |
| Monaco 语法高亮极简 | 4 token 大类 | 接入 LSP（mermaid / d2 已有官方 LSP） |
| AI 消息历史不持久化 | React state，刷新丢 | 写入 IndexedDB history store 按 project |
| Excalidraw AI 输出弱（DeepSeek） | 偶尔生成空 elements | 换更强模型 / 切换 packycode/Claude / 优化 Excalidraw few-shot |
| PNG/PDF 导出依赖客户端 Canvas | 大图可能 OOM | 服务端 rasterize 备份方案 |
| 没接 Kroki | 用现有 plantuml-server 替代 | 需要 BPMN/WaveDrom 等再加 |

---

## 13. License

V2 复用了 [smart-draw](https://github.com/liujuntao123/smart-draw)（**PolyForm Noncommercial 1.0.0**）的：
- `lib/postprocess/fixUnclosed.ts`（精简移植自 `lib/fixUnclosed.js`，370→100 行）
- 23 个模板的设计灵感（smart-draw 的 22 个 CHART_TYPE_LABELS）

**当前项目仅限非商用**。商用化前必须法务复审 + 替换或重写复用的代码部分。
