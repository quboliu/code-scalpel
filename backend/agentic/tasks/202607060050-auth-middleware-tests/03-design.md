# 03 方案设计

- **task-id**：202607060050-auth-middleware-tests
- **分工**：测试计划 Claude 定；测试代码派 codex；组长 review（尤其 alg-confusion 护栏）。

## 依据

`Claims{UserID uuid.UUID, Email string, jwt.RegisteredClaims}`；golang-jwt/jwt/v5 v5.3.0；secret = jwtConfig.Secret；OptionalAuth 语义：无 header 放行不注入 / 有 header 必须合法否则 401。

## 测试计划（auth_test.go，gin TestMode + httptest）

helper `mintToken(secret string, userID uuid.UUID, email string, exp time.Duration, method jwt.SigningMethod) string`。

**Auth**：
- 合法 HS256（正确 secret、未过期）→ 200，下游 handler 里 GetUserID/GetEmail == 签发值；
- 缺 Authorization → 401；
- 格式错（无 "Bearer " 前缀 / 错 scheme）→ 401；
- 过期 token → 401；
- 错 secret 签名（篡改）→ 401；
- **alg-confusion**：`jwt.New(jwt.SigningMethodNone).SignedString(jwt.UnsafeAllowNoneSignatureType)` 造 none-alg token → 401（**核心安全回归护栏**；证明 keyfunc 的 HMAC 校验挡住 alg 绕过）。

**OptionalAuth**：无 header → 200 且上下文无用户；合法 → 200 且注入；有但无效 → 401。

**GetUserID / GetEmail**：context 有 → (值,true)；无 → (零值,false)。

## 兼容/回滚

- 纯新增测试；回滚删文件。

## 验证

1. `go test ./pkg/api/middleware/ -cover -count=1` 覆盖率 vs 29.2% 上升、全绿；
2. 组长 review：alg=none 用例确断 401；合法用例确断上下文用户值等于签发值（非仅 200）。
