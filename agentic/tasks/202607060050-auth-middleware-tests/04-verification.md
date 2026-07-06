# 04 部署与验证

- **task-id**：202607060050-auth-middleware-tests

| 项 | 结果 |
| --- | --- |
| 生产代码改动 | **零**（只新增 auth_test.go） |
| `go test ./pkg/api/middleware/ -cover` | **29.2% → 56.1%**，全绿 |
| Auth 8 子测 | 全 PASS：合法 HS256 注入用户 / 缺 header / 错 scheme / 裸 token / 过期 / 错密钥 / **none-alg 拒绝** |

## 组长 review（安全护栏）

- **alg-confusion 回归护栏确认**：`none_algorithm_token_is_rejected` 用例用 `jwt.SigningMethodNone + UnsafeAllowNoneSignatureType` 造 none-alg token，拒绝组循环断 `rec.Code == 401`——证明 keyfunc 的 HMAC 校验挡住 alg 绕过，实跑 PASS；
- **合法用例断真实上下文值**：断 `GetUserID == 签发 userID` + `HasEmail`（非仅状态码 200）；
- OptionalAuth 三态（无 header 放行不注入 / 合法注入 / 有但无效 401）、GetUserID/GetEmail 命中未命中均覆盖。断言强，非走过场。
