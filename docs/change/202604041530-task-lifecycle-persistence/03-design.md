# 方案设计

## Task ID: 202604041530-task-lifecycle-persistence

## 最终方案：全局 Task Store + SSE 连接管理

### 核心思路

创建全局 Zustand Store（`useTaskStore`）管理所有 LLM 任务的生命周期，SSE 连接存活于 Store 而非组件。

### 架构

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│  QA Page    │────▶│  TaskStore   │────▶│  SSE Conn   │
│  Agent Page │     │  (Zustand)   │     │  (in Store) │
│  Task Center│◀────│              │     │             │
└─────────────┘     └──────────────┘     └─────────────┘
```

### 变更点清单

1. **新增 `web/app/src/stores/useTaskStore.ts`**
   - 全局任务状态管理
   - SSE 连接管理（不序列化）
   - 任务 CRUD + 取消
   - QA 消息累积
   - Agent 会话跟踪

2. **修改 QA 页面**
   - 消息从 Store 读取
   - `handleAsk` 委托给 Store
   - 组件卸载不中断 SSE
   - 新增取消按钮

3. **修改 Agent 页面**
   - 启动任务时注册到 Store
   - 导航离开后可重连

4. **修改任务中心**
   - 合并 Store 任务 + 后端 Agent 会话
   - QA 任务也可见和可取消

5. **修改 `api.ts`**
   - `qaStream` 支持 AbortSignal

### 回滚方案

纯前端改动，回滚 commit 即可。
