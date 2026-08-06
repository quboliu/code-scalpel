# TODO-023 后端现状

## 现状

- `pkg/api/auth.Service` 登录/注册后只签发 JWT。
- `pkg/api/middleware.Auth` 只校验 Bearer JWT，并把 `user_id/email` 放入 Gin context。
- 前端 BFF 的 HttpOnly cookie 保存的是这个 JWT。
- 后端没有 `session_id` context，也没有撤销、列表、rotation 能力。
- 迁移系统已 ledger 化；已有 `0100_gorm_automigrate` 不会在现有 DB 上再次跑，因此新增表必须注册后续迁移。

## 风险

- 仅清 cookie 不是后端 logout，旧 JWT 被复制后仍可用到过期。
- logout all sessions 若没有 DB 真源只能是 UI 假动作。
- 如果直接替换 JWT，会破坏 CLI 和旧的 Bearer 调用。
