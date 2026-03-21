# 现状分析

## 问题位置
`web/app/src/app/(dashboard)/codesets/[id]/agent/page.tsx`

## 关键代码路径
第 125 行：
```js
const displayStatus = isStreaming ? (liveStatus || 'running') : (session?.status || 'pending')
```
当 `sessionId` 为 null 时，`session` 为 undefined，`session?.status` 为 undefined，`displayStatus` 回退为 `'pending'`。

第 202 行：
```js
const isActive = displayStatus === 'pending' || displayStatus === 'running'
```
`'pending'` 使 `isActive = true`。

第 255、283、287 行：策略按钮和输入框都以 `isLoading || isActive` 作为 disabled 条件。

## 根因
`isActive` 的判断没有考虑 `sessionId` 是否存在。当页面首次加载、没有任何 session 时，`displayStatus` 回退为 `'pending'`，导致所有交互元素被错误禁用。

## 已知问题
这是一个初始状态 bug——只有在用户从未使用过 Agent 功能时才会触发。
