# 01 需求分析

- **task-id**：202607060050-auth-middleware-tests
- **级别**：A（补测试，安全回归护栏；不改生产代码）
- **来源**：路线图 **P0-5**（测试爬坡）；安全关键路径 `pkg/api/middleware/auth.go`（JWT 校验）**零测试**。

## 背景

`middleware.Auth` / `OptionalAuth` / `parseBearerClaims` 是全站鉴权入口（JWT HS256 校验），此前无任何测试。取证确认其 keyfunc **已正确校验签名方法**（非 HMAC 即拒，挡 alg-confusion 攻击）——本任务是给这套安全行为上**回归护栏**，防未来重构引入 JWT 绕过。

## 目标

覆盖 auth 中间件的安全关键行为：合法 token 放行并注入用户；过期/错签名密钥/**alg-confusion（none/非 HMAC）**/缺失/格式错 header 一律拒；OptionalAuth 的「可缺失、有则必合法」语义；GetUserID/GetEmail 上下文提取。

## 非目标

- 不改生产代码（keyfunc 已安全）；若测试意外揭出绕过，另开修复任务；
- 不测 token 生成侧（那在 pkg/api/auth service）。

## 影响范围

- 新增 `pkg/api/middleware/auth_test.go`。无生产变更。

## 验收标准

1. 用例覆盖：合法→200+用户注入；缺 header→401；格式错→401；过期→401；错密钥→401；**alg=none/非 HMAC→401（安全回归护栏，核心）**；OptionalAuth 三态；GetUserID/GetEmail 命中/未命中；
2. `go test ./pkg/api/middleware/ -cover` 覆盖率较 29.2% 上升、全绿；
3. 断言强（断状态码 + 上下文实际用户值），组长 review。
