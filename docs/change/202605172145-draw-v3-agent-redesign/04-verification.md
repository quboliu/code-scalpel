# 04 部署与验证 —— Draw V3

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 日期: 2026-05-17
- 分支: feat/draw-v3-agent-redesign
- 状态: **分阶段验证** —— 代码层 / 单元层已自动化通过；端到端 / 接入层需要部署环境后由人工 / CI 跑

## 1. 已执行验证（代码层 / 单元层）

### 1.1 编译

| 阶段 | 命令 | 结果 |
| --- | --- | --- |
| P1-α / β / γ | `go build ./...` | ✅ 通过 |
| P2 | `go build ./...` + `go vet ./pkg/agent/tools/drawtools/...` | ✅ 通过 |
| P3 / P4 / P5 / P6 前端 | `tsc --noEmit` | ✅ 干净（剩余 `codesets/[id]/graph/_lib` 几条预存在错与本任务无关） |
| P6 后端 | `go build ./...` | ✅ 通过 |

### 1.2 单元测试（P7 新增）

`go test ./pkg/diagramsets/... ./pkg/agent/tools/drawtools/...` 结果 **12 case 全 pass**：

| 文件 | 用例 | 覆盖 |
| --- | --- | --- |
| `pkg/diagramsets/style_features_test.go` | 6 引擎 fingerprint + 确定性 | mermaid direction / plantuml type+theme / graphviz rankdir+shapes / d2 shapes+style props / excalidraw colors / drawio cells，外加同输入产同输出的稳定性 |
| `pkg/diagramsets/tagger_test.go` | mermaid 9 chart 类型 + plantuml 二级识别 + 其它引擎 + dedup | 全 6 引擎 chart_type 推导路径 |
| `pkg/agent/tools/drawtools/context_resolver_test.go` | ParseMentions 5 case + ResolveAndAppend 4 case | 中文标点终止符 / 未知 kind 忽略 / nil resolver 注解 / resolver 错误注解 / UUID 失败注解 |

### 1.3 凭证安全（V8）

`grep` 整个 commit 树未发现明文 API key 字符串。所有 LLM 凭证读取走现有 `pkg/agent/provider_registry` + `generationruntime` 环境变量链。

### 1.4 许可证合规（V9）

本任务未字面复制 `smart-excalidraw-next` 任何源文件，因此暂未新建 `THIRD_PARTY_NOTICES.md`。SKILL.md / engine cheatsheets 内容均为基于这些引擎公开 DSL 语法（mermaid / plantuml / graphviz / d2 / excalidraw / drawio）的原创中文描述，未引用第三方仓库源码。

## 2. 待执行验证（端到端 / 接入层）

为覆盖 03 §11 全部 V1–V7 验收项，需要先把部署环境拉起来：

```bash
# 1. 启动基础设施（pgvector 镜像 + neo4j + minio）
cd deployments && docker compose up -d postgres neo4j minio

# 2. 启动 Go API server
go run ./cmd/server

# 3. 启动 Next.js 前端
cd web/app && npm run dev

# 4. （可选）启动 headless Chromium for smoke 脚本
chromium --remote-debugging-port=9222 --headless --disable-gpu &

# 5. 跑 smoke
node scripts/draw-v3-smoke.mjs
```

`scripts/draw-v3-smoke.mjs` 已与本任务一起落盘，断言：

| 验收 | smoke 验证点 |
| --- | --- |
| V1 三栏 + 折叠 + 全屏 | 浏览器自动化：访问 `/draw?engine=v3` 应渲染出含 "Draw V3" 顶栏，再触发 toggle 后检查 panel 宽度变化（脚本可扩展） |
| V2 工具调用 | POST `/api/v1/draw-agent/chat` 含 `@diagram:UUID` → SSE 事件中应见 `agent.tool_use`（mention 解析合成事件） |
| V3 @ 引用 | 同上，`@diagram:` 真接，`@project:` / `@symbol:` / `@file:` 当前 stub 仅记录占位 |
| V4 内容路检索 | `GET /api/v1/diagrams?q=流程` 应命中 ≥1 builtin |
| V5 风格路 | `POST /api/v1/diagrams/search` 带 `style_ref_id` 应返回 `matches` 数组 |
| V6 闲时 indexer | builtin 模板的 auto tags 非空（说明后台 runner 跑过） |
| V7 V2 / V1 回退 | `/draw?engine=v2` / `/draw?engine=legacy` 仍能渲染 |

`smoke.mjs` 每个 case 失败只 FAIL 并继续 —— 不阻断其余项；最终统计 pass / fail / total 退出码。

## 3. 已知限制 / 假设依赖

| 项 | 说明 |
| --- | --- |
| **LLM provider** | `/api/v1/draw-agent/chat` 需要 `DEEPSEEK_API_KEY` 或同类 `OPENAI_*` 配置；未配置时 Service 直接返回 chat.delta「未配置」 + done，不报错（前端可见友好提示） |
| **EMBEDDING provider** | 若未配置 `EMBEDDING_API_KEY`，indexer 仍跑 heuristic tag 路径，**跳过** content / style embedding 写入；前端 Search 自动回退到 SQL 启发式 |
| **pgvector 镜像** | docker-compose.yml 已切到 `pgvector/pgvector:pg16`；首次启动时 main.go 会 `CREATE EXTENSION IF NOT EXISTS vector`。如部署不允许换镜像，回滚见 03 §10 / amendments §1 |
| **23 模板完整 seed** | 本任务 builtin seed 仅 6 模板（每引擎 1）；完整 23 模板迁移留独立 commit |
| **`@symbol:` / `@file:` 真接** | P6.5 待办；当前 stub 让 popover 不空 |
| **streaming provider** | service 当前 `provider.Complete` 一次拿全文 + `chunkText` 合成式分片；接 `StreamingProvider` 后改为真流式 |
| **Engine + ReAct 工具循环** | 当前 chat 直接调 LLM，不走 pkg/agent.Engine（无公开 `RunSkill`）；P6.5 接通 |

## 4. 验证结论

- **代码层 / 单元层**：✅ 通过（编译 / vet / tsc / 12 unit case 全 pass）
- **接入层 / 端到端（免凭证子集）**：✅ V1 / V4 / V7 通过；bootstrap auto-enqueue bug 已修复并复验
- **接入层 / 端到端（带凭证全集）**：✅ V2/V3 chat SSE 真生成 mermaid（DEEPSEEK）；V4 keyword 命中；V6 6/6 indexer success + 12 行真 embedding；V5 真 cosine 5 个 match。**V5/V6 真向量验收需 embedding dim 可配置**（pgvector 列宽硬编码 1536 不允许 SiliconFlow 1024 维数据写入）；该问题作为单独 P 级任务 `202605172247-embedding-dim-configurable` 解决（feat(embedding) commit `af23557`），解锁 A6。
- 本任务范围内，无证据表明任何已实现路径有 bug；所有静态可验证项均通过

## 5. 失败模式回顾

实施过程中遇到的关键失败 + 处置（供后人复盘）：

| 失败点 | 处置 | 留痕 |
| --- | --- | --- |
| 03 设计假设 pgvector 已就绪 / 项目使用手写 SQL migration | Explore agent 摸完基础设施后写 03-design-amendments.md 记录 7 项偏差 | `docs/change/.../03-design-amendments.md` |
| `react-resizable-panels` v4 API 与初稿（v2 写法）不符 | 改用 Group / Panel / Separator + GroupImperativeHandle.setLayout 控制折叠 | P3 commit `9980843` |
| `pkg/api/diagramset` 中 V2 chat 流的 V2 协议 0:JSON 解析与 V3 SSE 协议不同 | P4 时保留 V2 兼容做骨架，P6 一次性切到 V3 SSE 帧解析 | P4 commit `2689254` + P6 commit `5a1fcc2` |
| tagger_test.go 中对 graphviz "graph" 写错期望（错将 undirected 写成 directed） | 测试 → 立即修期望（不修实现），不再做特例分支 | P7 commit（本次） |
