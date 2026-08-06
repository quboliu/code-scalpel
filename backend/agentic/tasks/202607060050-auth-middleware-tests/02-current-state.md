# 02 现状分析

## 文档信息

- Task ID: 202607060050-auth-middleware-tests
- 需求标题: JWT 鉴权 middleware 安全回归测试
- 日期: 2026-07-06
- 负责人: codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `pkg/api/middleware/auth.go`
- 关键服务: `Auth`、`OptionalAuth`、`parseBearerClaims`
- 关键页面: 不涉及前端页面
- 配置位置: `internal/config.JWTConfig`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/middleware/auth.go` | JWT Bearer 解析、签名校验、上下文注入 | 否 |
| `pkg/api/middleware/auth_test.go` | 本任务新增安全回归测试 | 是 |
| `internal/config/config.go` | `JWTConfig` 定义 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
HTTP 请求
  -> Auth / OptionalAuth middleware 读取 Authorization
  -> parseBearerClaims 校验 Bearer 格式、JWT 签名方法、签名与 claims
  -> 成功时写入 gin.Context user_id / email
  -> 下游 handler 通过 GetUserID / GetEmail 读取
```

### 2.2 关键调用说明

- `Auth` 要求必须有 `Authorization` header，缺失或非法时返回 401。
- `OptionalAuth` 无 header 时放行但不注入用户，有 header 时沿用同一套 JWT 校验，非法时返回 401。
- `parseBearerClaims` 使用 `jwt.ParseWithClaims`，keyfunc 会拒绝非 `jwt.SigningMethodHMAC` 的 token method。

## 3. 当前实现机制

### 3.1 功能行为

- Bearer token 合法时，`Auth` 和 `OptionalAuth` 都会写入 `ContextKeyUserID` 与 `ContextKeyEmail`。
- Bearer 格式错误、token 过期、签名密钥错误、签名方法异常时返回 401。

### 3.2 关键逻辑

- Header 解析使用 `strings.SplitN(authHeader, " ", 2)` 并要求 scheme 等于 `Bearer`。
- JWT claims 使用 `Claims{UserID, Email, jwt.RegisteredClaims}`。
- 签名方法检查当前已经限制为 HMAC，能挡住 `alg=none` 绕过。

### 3.3 已有保护/约束

- 生产代码已经有签名方法类型检查。
- 本任务不改生产逻辑，只为安全行为补测试护栏。

## 4. 已知问题

- `pkg/api/middleware/auth.go` 当前没有测试覆盖，JWT 鉴权安全行为缺少回归保护。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `pkg/api/middleware`

### 5.2 相关接口

- `Auth(config.JWTConfig) gin.HandlerFunc`
- `OptionalAuth(config.JWTConfig) gin.HandlerFunc`
- `GetUserID(*gin.Context) (uuid.UUID, bool)`
- `GetEmail(*gin.Context) (string, bool)`

### 5.3 相关配置

- `JWTConfig.Secret` 用作 HMAC 签名密钥。

### 5.4 相关表结构 / 存储结构

- 不涉及数据库或持久化存储。

## 6. 上下游影响

### 6.1 上游依赖

- 测试依赖 `gin`、`net/http/httptest`、`golang-jwt/jwt/v5` 与 `google/uuid`。

### 6.2 下游影响

- 纯新增测试，不改变运行时行为。

## 7. 现状结论

- 当前方案是否满足需求: 功能实现看起来满足，但缺少测试护栏。
- 主要缺口: Auth / OptionalAuth / getter 零专项测试，尤其没有 `alg=none` 安全回归用例。
- 后续设计重点: 严格按 03 方案新增测试，合法路径断上下文实际值，拒绝路径断 401。
