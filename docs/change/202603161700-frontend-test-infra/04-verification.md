# 验证说明

## 测试运行结果
```
Test Files  3 passed (3)
     Tests  31 passed (31)
  Duration  914ms
```

## 测试覆盖模块
- `lib/api.test.ts` — resolveApiBase (2 测试) + ApiError (3 测试)
- `lib/graph-types.test.ts` — extractPackage (4) + derivePackage (5) + deriveDisplayLabel (4) + shortenLabel (4) + getNodeTypeStyle (3) + getEdgeTypeStyle (2) + createGraphState (1) = 23 测试
- `stores/auth-store.test.ts` — 初始状态 (1) + logout (1) + checkAuth 无 token (1) = 3 测试

## 构建验证
- vitest 配置正确支持 `@/*` path alias
- jsdom 环境正常工作（localStorage 等 API 可用）
