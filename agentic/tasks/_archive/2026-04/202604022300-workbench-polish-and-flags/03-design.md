# 方案设计：工作台优化 + Feature Flags 可编辑

## 文档信息

- Task ID: 202604022300-workbench-polish-and-flags
- 任务级别: A 级
- 日期: 2026-04-02

## Context

Agent 工作台 P0 已上线，但存在若干 bug 和体验缺失。本次任务修复已知问题并将 Feature Flags 从只读升级为可编辑，使工作台具备真正的配置管理能力。

---

## 变更清单

### 1. Bug 修复：Memory CreatedAt 为零值（S 级）

**问题**：`pkg/api/agent/handler.go` 的 `CreateMemory` 没设置 `CreatedAt` 和 `LastUsed`，导致时间字段是 Go 零值。

**修复**：在 handler 中设置 `time.Now()`。

**文件**：`pkg/api/agent/handler.go` — `CreateMemory` 方法

### 2. 策略详情补全 SynthesisPrompt（S 级）

**问题**：`GET /agent/strategies/:name` 已返回 `synthesis_prompt`，但策略中心页面没渲染。

**修复**：在 `StrategyCard` 展开区域添加 SynthesisPrompt 显示（只读代码块）。

**文件**：`web/app/src/app/(dashboard)/agent-workbench/strategies/page.tsx`

### 3. 记忆中心增加删除功能（S 级）

**问题**：全局记忆页只有展示，缺少删除按钮。

**修复**：每条记忆右侧添加删除按钮，调用 `DELETE /projects/:id/agent/memory/:memory_id`。需要 `project_id` 从记忆条目中获取。

**文件**：`web/app/src/app/(dashboard)/agent-workbench/memory/page.tsx`

### 4. Feature Flags 可编辑（A 级）

**后端**：
- 新增 `PUT /agent/flags` 端点 — 接受 `{key: string, value: any}` 更新单个 flag
- `Engine` 新增 `SetFeatureFlag(key string, value any)` 方法
- `FeatureFlags` 已有 `Set(key, value)` 方法，直接调用

**前端**：
- LLM 配置页 Feature Flags 区域：布尔值 flag 显示 toggle switch，字符串/数字 flag 显示编辑 input
- 切换/修改后调用 `PUT /agent/flags` 并刷新

**文件**：
- `pkg/api/agent/handler.go` — 新增 `UpdateFlagHandler` + 路由
- `pkg/agent/engine.go` — 新增 `SetFeatureFlag`
- `web/app/src/lib/api.ts` — 新增 `updateFlag` 方法
- `web/app/src/app/(dashboard)/agent-workbench/llm/page.tsx` — Feature Flags 区域改为可编辑

---

## 实施顺序

1. 后端：修 Memory CreatedAt + 新增 PUT /agent/flags
2. 前端：修策略 SynthesisPrompt + 记忆删除 + Flags 可编辑
3. 构建验证 + 部署

## 验证

1. 创建记忆后 created_at 显示正确时间
2. 策略展开后显示 SynthesisPrompt
3. 记忆中心可删除条目
4. Feature Flags toggle 开关实时生效
5. `go build` + `make docker-build` 通过
