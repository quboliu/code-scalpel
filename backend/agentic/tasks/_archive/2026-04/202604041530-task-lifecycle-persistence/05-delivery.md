# 交付总结与闭环

## Task ID: 202604041530-task-lifecycle-persistence

## 变更说明

### 改了什么

创建全局任务 Store（`useTaskStore`），将所有 LLM 任务的 SSE 连接和状态管理从组件本地迁移到全局 Zustand Store，实现跨页面导航任务持久化。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
|------|---------|------|
| `web/app/src/stores/useTaskStore.ts` | 新增 | 全局任务状态管理 Store |
| `web/app/src/app/(dashboard)/codesets/[id]/qa/page.tsx` | 修改 | QA 页面使用 Store 管理消息和 SSE，新增取消按钮 |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx` | 修改 | Agent 页面启动任务时注册到全局 Store |
| `web/app/src/app/(dashboard)/tasks/active/page.tsx` | 修改 | 任务中心合并展示后端 Agent 会话 + 前端 QA 任务 |

### 为什么这么改

- **根本问题**：LLM 任务的状态和 SSE 连接绑定在 React 组件的 `useState` 中，组件卸载（导航离开）即丢失
- **解决方案**：将 SSE 连接和消息状态提升到全局 Zustand Store，组件只是 Store 的消费者
- **QA 特殊处理**：QA 的 SSE 是 POST 请求（连接即计算），必须保持连接存活才能继续接收数据
- **Agent 差异化处理**：Agent 后端独立运行，Store 只需跟踪 sessionId 并维护监控流

### 接口/数据变更

无后端改动。纯前端状态管理优化。

### 回滚方案

回滚 Git commit 即可，纯前端改动无副作用。

## 闭环验收

### 需求完成度

| 需求项 | 状态 | 说明 |
|-------|------|------|
| 可中断 | ✅ | QA 新增取消按钮，Agent 已有取消，任务中心可取消所有任务 |
| Memory 集成 | ⏳ | Memory 开关需后续迭代（Agent 已接入 Memory，QA 暂未接入） |
| 切页面不中断 | ✅ | SSE 连接在 Store 中存活，导航不中断 |
| 任务中心监控 | ✅ | 任务中心合并展示 QA + Agent 任务，实时状态和进度可见 |

### 遗留问题

1. QA 的 Memory 集成需后续开关支持
2. Graph Explain 的流式任务暂未纳入（使用频率低，优先级低）
