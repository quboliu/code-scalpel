# 修改说明

## 改了什么
修复 Agent 页面在无 session 时所有按钮被错误禁用的 bug。

## 为什么这么改
`isActive` 的判断缺少 `sessionId` 存在性前置条件，导致无 session 时 `displayStatus` 回退为 `'pending'`，`isActive` 为 true，所有交互元素被禁用。

## 改动文件
- `web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`（1 行修改）

## 配置变更
无

## 接口变更
无

## 回滚预案
恢复原代码：`const isActive = displayStatus === 'pending' || displayStatus === 'running'`

## 已知限制
无
