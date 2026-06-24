# 修改说明：P1/P2/P3 综合改进

## 改动总览

| 优先级 | 功能 | 状态 |
|--------|------|------|
| P1-1 | 前端入口统一 | ✅ 完成 |
| P1-2 | Agent execute_cypher 工具 | ✅ 完成 |
| P2-1 | QA 对话上下文 | ✅ 完成 |
| P2-2 | QA 真正流式输出 | ✅ 完成 |
| P2-3 | Embedding 自动化 | ✅ 完成 |
| P3-1 | Agent 错误恢复 | ✅ 完成 |
| P3-2 | 成本控制（Token 追踪） | ✅ 完成 |
| P3-3 | Agent + Generation 合并 | ⏳ 设计完成，未实施 |

## 改动文件清单

### 后端（Go）

| 文件 | 改动 |
|------|------|
| `pkg/agent/executor.go` | 新增 execute_cypher 工具（ToolInfo + Execute case） |
| `pkg/agent/engine.go` | 新增工具失败重试机制 + isTransientError |
| `pkg/api/graph/dto.go` | QARequest 增加 History 字段 + QAMessage 类型 |
| `pkg/api/graph/handler.go` | SSE handler 改为流式输出 + history 传递 |
| `pkg/api/graph/service.go` | 新增 AskQuestionStream + 全链路 history 传递 |
| `pkg/generation/provider.go` | Message/TokenUsage/StreamingProvider 类型 |
| `pkg/generation/deepseek.go` | buildMessages + extractTokenUsage + 移除重复 StreamCallback |
| `pkg/generation/embedder.go` | 新增 AutoEmbedder 实现 |
| `pkg/rag/pipeline.go` | 公开 Retrieve/AssembleContext/BuildSystemPrompt + history 传递 |
| `pkg/worker/worker.go` | EmbeddingGenerator 接口 + triggerEmbeddingGeneration |

### 前端（TypeScript/React）

| 文件 | 改动 |
|------|------|
| `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` | 新增 5 个 Tab |
| `web/app/src/app/(dashboard)/codesets/[id]/explorer/page.tsx` | 从 graph-db 迁移 |
| `web/app/src/app/(dashboard)/codesets/[id]/catalog/page.tsx` | 从 graph-db 迁移 |
| `web/app/src/app/(dashboard)/codesets/[id]/analysis/page.tsx` | 从 graph-db 迁移 |
| `web/app/src/app/(dashboard)/codesets/[id]/query/page.tsx` | 从 graph-db 迁移 |
| `web/app/src/app/(dashboard)/codesets/[id]/insights/page.tsx` | 从 graph-db 迁移 |
| `web/app/src/app/(dashboard)/graph-db/*/page.tsx` | 全部改为重定向 |
| `web/app/src/components/layout/top-navbar.tsx` | 移除 Graph DB 导航项 |

## 接口变更

### QA 请求扩展（向后兼容）
```json
POST /api/v1/projects/:id/graph/qa
{
  "question": "...",
  "history": [                    // 新增，可选
    {"role": "user", "content": "..."},
    {"role": "assistant", "content": "..."}
  ]
}
```

### 新增内部接口
- `generation.StreamingProvider` — 流式 LLM 调用接口
- `generation.StreamCallback` — 流式回调函数类型
- `generation.TokenUsage` — Token 使用量
- `generation.Message` — 对话消息
- `worker.EmbeddingGenerator` — Embedding 生成接口

## 配置变更

无新增必需配置。Worker 的 `EmbeddingGenerator` 是可选的，不传则跳过自动 embedding。
