# 交付总结与闭环：QA Phase 5 收尾

## 变更说明

### 改了什么

1. **Token 用量透传**（后端 → 前端）
   - `pkg/rag/types.go`：`PipelineMetadata` 新增 `Usage *TokenUsage` 字段
   - `pkg/rag/pipeline.go`：将 `CompletionResult.Usage` 写入 `PipelineMetadata.Usage`
   - `web/app/src/lib/api.ts`：新增 `TokenUsage` 接口，`PipelineMetadata` 新增 `usage` 字段
   - `web/app/.../qa/page.tsx`：助手消息底部显示 token 用量明细

2. **错误处理增强**（前端）
   - 新增 `classifyError()` 函数，根据错误信息分类为网络错误/超时/一般错误
   - 不同错误类型显示不同图标和建议
   - 错误框底部提供重试按钮，点击重新发送原始问题
   - 支持深色模式样式

3. **辅助改进**
   - `ChatMessage` 类型新增 `question` 和 `usage` 字段
   - 助手消息保存对应的用户问题，用于重试

### 改动文件清单

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| pkg/rag/types.go | 修改 | 新增 TokenUsage 类型，PipelineMetadata 增加 usage 字段 |
| pkg/rag/pipeline.go | 修改 | 将 LLM completion 的 token 用量写入 pipeline metadata |
| web/app/src/lib/api.ts | 修改 | 新增 TokenUsage 接口 |
| web/app/.../qa/page.tsx | 修改 | 错误分类 + 重试按钮 + token 用量显示 |

### 配置变更
无。

### 接口变更
`QAResponse.pipeline.usage` 新增可选字段（向后兼容）。

### 回滚预案
`git revert` 即可回滚，所有改动为增量性质。

## 闭环验收

| 验收项 | 状态 |
|--------|------|
| 错误分类显示（网络/超时/其他） | ✅ 已实现 |
| 重试按钮 | ✅ 已实现 |
| Token 用量后端透传 | ✅ 已实现 |
| Token 用量前端显示 | ✅ 已实现 |
| 双语支持 | ✅ 已实现 |
| Go 编译通过 | ✅ 通过 |
| TypeScript 编译通过 | ✅ 通过 |

## 遗留问题
无。

## 上线建议
可直接发布，所有改动向后兼容。
