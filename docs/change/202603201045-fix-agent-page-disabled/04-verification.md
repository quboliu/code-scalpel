# 部署与验证

## 构建检查
- `docker compose build frontend` 构建成功 ✅

## 部署
- `docker compose up -d frontend` 重新部署前端 ✅

## 逻辑验证
修改前：
```js
const isActive = displayStatus === 'pending' || displayStatus === 'running'
// 当 sessionId=null 时，displayStatus='pending'，isActive=true → 所有按钮禁用
```

修改后：
```js
const isActive = !!sessionId && (displayStatus === 'pending' || displayStatus === 'running')
// 当 sessionId=null 时，isActive=false → 按钮可用
// 当有 session 且状态为 pending/running 时，isActive=true → 按钮正确禁用
```

## 场景覆盖
1. 无 session 首次进入：`sessionId=null` → `isActive=false` → 按钮可用 ✅
2. 有 session 正在运行：`sessionId` 有值，`displayStatus='running'` → `isActive=true` → 按钮禁用 ✅
3. 有 session 已完成：`sessionId` 有值，`displayStatus='success'` → `isActive=false` → 按钮可用 ✅
