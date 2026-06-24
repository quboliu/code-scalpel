# 方案设计

## 候选方案

### 方案 A：修改 `displayStatus` 的默认值
将 `session?.status || 'pending'` 改为 `session?.status ?? null`，使无 session 时 displayStatus 为 null。
- 优点：从源头解决
- 缺点：需要同时修改 StatusBadge 等组件处理 null 的情况

### 方案 B：修改 `isActive` 增加 `sessionId` 前置条件
将 `isActive = displayStatus === 'pending' || displayStatus === 'running'` 改为 `isActive = !!sessionId && (displayStatus === 'pending' || displayStatus === 'running')`。
- 优点：改动最小，语义最清晰——"只有在有 session 的情况下才可能处于活跃状态"
- 缺点：无

## 最终方案
选择方案 B。改动一行，逻辑清晰，不影响其他组件。

## 变更点清单
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx` 第 202 行

## 回滚方案
恢复原行：`const isActive = displayStatus === 'pending' || displayStatus === 'running'`
