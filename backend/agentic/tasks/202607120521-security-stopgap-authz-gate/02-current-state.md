# 02 现状分析：8 条红线独立复核 + 路由授权面测绘

- **task-id**：202607120521-security-stopgap-authz-gate
- **证据等级**：静态读（源码逐行）+ 结构推理（路由枚举运行产物）
- **基线**：后端 `main@855ecbf`、前端 `main@801ff1b`（与评审一致，两仓干净）

## 1. 红线逐条独立复核（不采信评审，全部亲自打开源码）

| 红线 | 源码位置 | 复核结论 |
| --- | --- | --- |
| R1 profile IDOR | `pkg/api/profile/handler.go:31-85` | **坐实**。三个 handler 只取 `c.Param("id")`，全程不读认证用户。`Service` 方法签名根本不收 `userID`，`Repository` 也没有 project 查询能力——**整包零授权**，是全后端唯一一个。 |
| R2 硬编码账号 | `pkg/agent/cody.go:24-27` | **坐实**。明文常量 `publicCodyUserPassword = "anonymous-public-password-2026"`，`cody.go:224` bcrypt 后正常入 users 表。`pkg/api/auth/service.go:81-99` 的 `Login` 是裸 bcrypt 比对，**无任何 system 账号黑名单**。 |
| R3 登录页 XSS | `src/app/login/page.tsx:15,26` | **坐实**。`searchParams.get('redirect')` 零校验直接 `window.location.href = redirect`。叠加 `next.config.js:15` CSP 含 `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:`，无兜底。 |
| R4 JWT 架空 revoke | `pkg/api/middleware/auth.go` `AuthWithSession` | **坐实**。JWT 解析成功 → `setAuthContext(c, claims.UserID, claims.Email, uuid.Nil)` → `c.Next()`。**session 校验只存在于 JWT 解析失败的兜底分支**。`auth/service.go:181` 的 `authResponse` 同时签发无状态 JWT + session token 两套凭证。 |
| R5 会话 IDOR | `pkg/agent/conversation_store.go:72-77` | **坐实**。`GetOrCreateConversationByID(convID, surface, entityID, userID)` 收了 `userID`，found 分支 `s.db.First(&conv, "id = ?", convID)` 命中即 `return &conv, nil`——**从不比对 UserID / Surface**。 |
| R6 LLM 零限流 | `pkg/api/router.go:205-209` | **坐实**。全站仅 4 个限流器（`auth_public` / `observability_overview` / `cody_public` / `graph_query`），生成端点一个都没有。 |
| R7 secret 入日志 | `internal/database/postgres.go:21` | **坐实**。`logger.Default.LogMode(logger.Info)` **无条件**——GORM Info 会把带参 SQL 全量打进 stdout。且 `pkg/runtimeconfig/runtime_config.go:43` 的 `APIKey` 全仓**搜不到任何加密**。 |
| R8 4xx→200 | `pkg/api/middleware/error_envelope.go` | 依评审运行时证据；根因为 Gin `serveError`（NoRoute/NoMethod）走先 `Write` 后隐式 200 的路径，绕过 envelope 包装器捕获。 |
| D6 数据丢失 | `StudioShell.tsx:253-259` + `realStore.ts:105-113` | **坐实且比评审描述更糟**（见第 3 节）。 |

## 2. 路由授权面测绘（本任务的核心新证据）

用 in-memory sqlite + neo4j stub + 假 provider 凭证构造真实 `gin.Engine`，枚举
`engine.Routes()`：

- **全量 322 条路由**，分布在 23 个 handler 包。
- gin 的 `RouteInfo.Handler` 携带**完整包路径**（如
  `.../pkg/api/profile.(*Handler).List-fm`），这把「路由 → handler 包 → 该包有没有
  授权调用」串成了**可静态断言的链条**——这是授权门可行的技术基础。

### 2.1 一个差点埋进门里的陷阱（必须记录）

`pkg/api/agent_runtime_builder.go:67-77` 的 `registerAgentRuntime` 在
`r.neo4jClient == nil` **或** `providerRegistry.Len() == 0` 时**直接 early-return**。

用 nil 依赖构造 router 只能枚举到 **268** 条路由；补齐依赖后是 **322** 条。差掉的
54 条是：`agent` 36 + `cody` 8 + `routine` 10。

**而 R2（public Cody）与 R5（会话 IDOR）恰好就住在这 54 条里。** 也就是说，一个用
nil 依赖草率搭起来的授权门，会**恰好在它最该护住的地方瞎掉**。

结论：门必须用能点亮全部条件注册分支的依赖来构造，且必须**双向**校验（详见设计）。

### 2.2 授权机制碎片化实测

| 机制 | 非测试调用点 | 说明 |
| --- | :---: | --- |
| `authz.Can`（choke point） | 25 | 仅覆盖 26 个 api 子模块中的 **10** 个 |
| `assets.CanRead` / `CanMutate` | 24 | 平行决策轨 |
| 裸 `"owner_id = ?"` SQL 谓词 | 5 | 查询层收敛 |
| 手写 `OwnerID ==` / `!=` 比较 | 11 | 生产路径 |
| **零授权** | — | **`pkg/api/profile`（R1）** |

`pkg/authz/authz.go` 的 `Can` 本身设计良好：fail-closed、零值 owner 不放行、
Subject/Action/Resource 三维为 org/RBAC 预留。**问题不在 choke point 的质量，在它的
采用率。** profile 的 P0 正是「五条并行表达方式之外，还能漏进第六条：什么都不写」的
直接产物。

## 3. D6 数据丢失向量：比评审描述更糟

```
StudioShell.tsx:253  // 注释原文提到修 D-7 数据污染
StudioShell.tsx:254  commit('', 'external')            // 先清空画布
StudioShell.tsx:257  store.getContent(leaf).then(...)  // ← 无 .catch，无错误态
realStore.ts:105-113 saveContent → 裸 PATCH，无 base revision
```

第 253 行注释**自承**此处修过一次数据污染事故（D-7），而当时的修法（切文件先清空）
**正是现在这个 bug 的成因**：`getContent` 一旦 reject，画布停在空字符串且无错误态，
用户一敲键盘，800ms autosave 就把空内容盲写覆盖真实文件。

前端 HEAD 提交 `801ff1b` 的标题就是那个 D-7 修复——**上一个数据丢失 bug 的修复，亲
手造出了下一个数据丢失 bug**。这坐实了评审的判断：同一不变量没有上升到共享层，符合
仓库「同一问题翻车就回共享组件做根本解」的纪律触发条件。

严重性再评估：IDOR 是**泄露**数据（可恢复）；这个是**销毁**用户作品（不可恢复），
且**不需要攻击者，一次网络抖动就够**。故提级进第一波。

## 4. 现有门禁盘点（决定新门焊在哪）

`make gate` → `scripts/gate.sh`，现有步骤：Go 版本同步 → workbench 命名冻结 →
OpenAPI 漂移 → `go vet` → `golangci-lint` → 三二进制构建 → `go test` + 覆盖率棘轮。

**缺的正是授权门。** 且现有 OpenAPI 漂移门是**单向**的（只防 spec 幽灵，不防新路由
不进 spec）——评审 D1 点名的缺陷。新授权门必须从第一天就是双向的，不重蹈覆辙。

新门以 **Go 测试**形态落在 `pkg/api/`，天然被 `gate.sh` 的 `go test ./...` 步骤收编，
无需新增脚本、也不碰任何 workflow 文件（符合 CI 搁置裁决）。

## 5. 待改动面清单

**后端**：`pkg/api/profile/{handler,service,repository,repository_gorm}.go`、
`pkg/agent/cody.go`、`pkg/agent/conversation_store.go`、`pkg/api/auth/service.go`、
`pkg/api/middleware/auth.go`、`pkg/api/router.go`、`internal/database/postgres.go`、
`internal/models/user.go`、`internal/migrate/registry.go`（新迁移 **0132**）、
新增授权门测试 + 清单。

**前端**：`src/app/login/page.tsx`、`next.config.js`、
`src/components/studio/StudioShell.tsx`、`src/lib/studio/realStore.ts`。
