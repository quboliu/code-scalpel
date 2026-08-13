# Draw 用户文档

> **新加坡中文** · Code Scalpel 单引擎绘图模块（DrawAgent + 弹性三栏 + Diagram Sets 向量化）。
> 入口：`/draw`。旧的 `?engine=v2 / v3 / legacy` 已停用，命中即 404。

## 1. 界面速览

```
┌─ TopToolbar ──────────────────────────────────────────────────────────────┐
│ [折叠左] [折叠右] [全屏]  · 引擎: Mermaid · 流程   · 主题: light/dark/system │
├──────────────┬─────────────────────────────────────┬──────────────────────┤
│ 左栏 3 Tab    │ 中间：Monaco 源码 + Canvas 预览     │ 右栏：AIChat         │
│ • 模板库      │  ┌─────────────┬─────────────────┐  │  ┌────────────────┐  │
│ • 我的图集    │  │  Monaco     │  Preview / 画布 │  │  │ 时间线 / 消息   │  │
│ • 项目        │  │  ~30% 宽    │  ~70% 宽        │  │  │                │  │
│              │  └─────────────┴─────────────────┘  │  │ MentionInput   │  │
│ 可折叠 + 持久 │  EngineSelector 在 Canvas 上方       │  │ @ 候选 popover  │  │
└──────────────┴─────────────────────────────────────┴──────────────────────┘
```

三栏可拖拽 / 折叠 / 全屏；layout 状态 + 主题持久化到 localStorage `drawV3LayoutV1`。

---

## 2. 6 个引擎

| 引擎 | 类型 | 适合场景 | 渲染方式 |
| --- | --- | --- | --- |
| **Mermaid** | 代码型 | 流程/时序/类/ER/甘特/思维导图 | 客户端 `mermaid` npm |
| **PlantUML** | 代码型 | UML 全家桶 | 服务端 `plantuml-server` :8180 |
| **Graphviz** | 代码型 | 任意有向图 / 网络拓扑 | 客户端 `@hpcc-js/wasm-graphviz` |
| **D2** | 代码型 | 现代风简洁图 | 客户端 `@terrastruct/d2` WASM |
| **Excalidraw** | 画布型 | 手绘风白板 | 客户端 + JSON 双向绑定 |
| **Draw.io** | 画布型 | 专业流程图 / 网络图 | iframe + `embed.diagrams.net` + PostMessage |

切引擎：Canvas 上方 EngineSelector 直接点。**切引擎会重置源码为该引擎的 defaultSource**（除非从模板库点了模板切）。

---

## 3. 源码是 Single Source of Truth

整个模块围绕一句话：**每个图都有一份机器/人都能读写的源码；AI 和人在源码上协作迭代**。

- 代码型（Mermaid/PlantUML/Graphviz/D2）：原生就是文本 DSL
- Excalidraw：JSON（`{ elements, appState }`）
- Draw.io：XML（`<mxGraphModel>...`）

Monaco 是唯一可信副本；Canvas 改动通过 `onCanvasChange` 序列化回 Monaco。

---

## 4. DrawAgent + 流式 SSE

右栏 AIChat 走 `POST /api/v1/draw-agent/chat`，单 POST + SSE 7 类事件：

| event | 用途 |
| --- | --- |
| `agent.thought` | 步骤说明文本（如「正在以 mermaid 引擎生成…」） |
| `agent.tool_use` | 工具被调用（id / name / args） |
| `agent.tool_result` | 工具返回（summary） |
| `source.delta` | 增量源码写入 Monaco |
| `source.final` | 最终完整源码（兜底覆盖） |
| `chat.delta` | LLM 增量自然语言（流式） |
| `done` | server 端流终结 |

请求 body：`{ engine, message, source, chart_type?, project_id?, history? }`。

### @ 引用

| 语法 | 行为 |
| --- | --- |
| `@diagram:<id>` | 直接拼接模板源码（已实装） |
| `@symbol:<name>` | neo4j SearchEntities（stub） |
| `@file:<path>` | filesService（stub） |
| `@project:<name>` | 项目元信息（stub） |

popover 候选实时拉 `/api/v1/diagrams` + 项目列表。

---

## 5. 左栏 3 Tab

### Tab 1：模板库

- 拉 `/api/v1/diagrams?q=<keyword>&engine=<engineId>`，按 cosine + heuristic 排序
- 点卡片 → 把源码灌入 Monaco（同步切引擎）
- 双路检索：内容 + 风格（pgvector cosine）；keyword 仅做 fallback

### Tab 2：我的图集

- 用户保存的图（暂留 placeholder；写入流程跟随 `/api/v1/diagrams` POST）

### Tab 3：项目

- IndexedDB 持久化的项目列表（来自 hooks/useDrawProject）；切项目 = 切 source + engine

---

## 6. Diagram Sets 向量化

入库每条 diagram 自动跑：

| 步骤 | 产出 |
| --- | --- |
| **风格特征提取** | engine + chart type + 节点 / 边数等 → 启发式标签 |
| **content embedding** | description + source 摘要 → pgvector(N) |
| **style embedding** | 风格特征序列化 → pgvector(N) |
| **auto tags** | tagger 规则匹配引擎 + 图类型 → namespace=`auto` |

后台 goroutine（`pkg/diagramsets/runner.go`）每 5s 取 pending job；失败 retry 由 reset SQL 触发。

### 双路检索

`POST /api/v1/diagrams/search { intent: 'similar'|'topic', style_ref_id?, q?, top_k }`：

- intent=`similar`：用 style_ref_id 取该图的 style embedding 做 cosine
- intent=`topic`：用 q embedding 走 content cosine
- 返回前 K 条 + content / style 双路 score + final 融合

---

## 7. 导出

EngineSelector 旁有 ExportMenu，按引擎能力暴露 SVG / PNG / PDF；大图 PNG 可能 OOM（客户端 Canvas），未来改服务端 rasterize。

---

## 8. 服务端渲染代理 `/api/draw/render`

仅 PlantUML 需要服务端（PlantUML 是 Java 进程）。Next.js route 转 GET 到 `${PLANTUML_BASE_URL}/svg/<encoded>`，返 SVG 流。

---

## 9. 环境变量速查

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | （build-time inline） | 前端 fetch 后端 API 的 base URL（Go server :8080） |
| `PLANTUML_BASE_URL` | `http://localhost:8180` | PlantUML 服务端 |
| `EMBEDDING_PROVIDER` | `openai` | Embedding provider 标识 |
| `EMBEDDING_BASE_URL` | `https://api.openai.com/v1` | Embedding 端点，须含 `/v1`，embedder 内部拼 `/embeddings` |
| `EMBEDDING_API_KEY` | （空） | Embedding key |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding 模型名 |
| `EMBEDDING_DIMENSIONS` | `1536` | 向量维度（同时控制 pgvector 列宽，启动期自动 ALTER） |
| `EMBEDDING_SEND_DIMENSIONS` | `false` | 是否把 `EMBEDDING_DIMENSIONS` 作为上游 `dimensions` 参数发送；仅 `text-embedding-3-*` 支持，固定维度模型保持 `false` |

凭证安全：**不要 cat 整个文件当 key**。宿主机密钥文件只放在项目 BUILD 的
`secrets/.api_key`，格式为 `<provider>=<value>` 多行：
```bash
CS_API_KEY_FILE=/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/secrets/.api_key
DRAW_AI_API_KEY="$(awk -F= '$1==\"DEEPSEEK\" {print $2}' "$CS_API_KEY_FILE" | tr -d '\r\n ')"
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

1. 改 `EMBEDDING_*` 全套 env（或 BUILD `secrets/.api_key` 里的 `EMBEDDING=` /
   `EMBEDDING_BASE=` 行）
2. 重启 server：启动期 `ensureVectorDim` 会把 `diagram_embeddings.vector` 列宽自动 ALTER 到新 dim（仅当表为空时；非空表会 fatal 退出，需先 `TRUNCATE diagram_embeddings` 或 dump 备份）
3. 把现存 `diagram_index_jobs` 重置为 pending：`UPDATE diagram_index_jobs SET status='pending', completed_at=NULL, attempts=0`
4. runner 自动重跑，30s 内 6 条 builtin embedding 应当全部成功

`EMBEDDING_DIMENSIONS` 是本系统期望向量长度，客户端会校验上游返回向量长度是否一致。默认不会把它发送给上游；只有 OpenAI `text-embedding-3-small` / `text-embedding-3-large` 需要请求降维时，才设置 `EMBEDDING_SEND_DIMENSIONS=true`。SiliconFlow `BAAI/bge-m3` 等固定维度模型必须保持默认 `false`。

启动日志会打印 `Vector column dim aligned, from=<旧>, to=<新>`（首次切换）或 `already aligned`（无变化）。`EMBEDDING_DIMENSIONS` 超出 `[1, 16000]` 时 server 启动 fatal。

---

## 10. 已知限制 / 路线图

| 限制 | 当前 | 计划 |
| --- | --- | --- |
| chat 不走 ReAct 工具循环 | 单次 LLM + mention 注入 | P6.5：pkg/agent.Engine 加公开 RunSkill |
| `@symbol` / `@file` 真接 | popover 出现但不解析 | P6.5：接 neo4j + filesService |
| streaming provider | `chunkText` 合成式分片 | 接真 StreamingProvider |
| 23 模板完整 seed | 6 builtin | bootstrap 扩 |
| 模板缩略图 | 无 | indexer 加 PNG / SVG + S3 |
| AttachmentTabs file / image | 仅文本 | base64 + 多模态 prompt |
| Excalidraw AI 输出弱（DeepSeek） | 偶尔生成空 elements | 换更强 model / 优化 few-shot |
| PNG/PDF 大图 OOM | 客户端 Canvas | 服务端 rasterize 备份 |

---

## 11. License

复用了 [smart-draw](https://github.com/liujuntao123/smart-draw)（**PolyForm Noncommercial 1.0.0**）的：
- 模板灵感（23 个 CHART_TYPE_LABELS）

详见 `THIRD_PARTY_NOTICES.md`。
