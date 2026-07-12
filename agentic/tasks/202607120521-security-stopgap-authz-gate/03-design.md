# 03 方案设计：授权门 + 8 条红线根本解

- **task-id**：202607120521-security-stopgap-authz-gate
- **分级**：P 级（含第 7 节风险 / 回滚 / 灰度 / 监控）

## 0. 设计总纲

**每条红线的出口必须是一个机制，不是一个补丁。** 判据：修完之后，同类缺陷是否还能
以「新写一个功能面时忘了做 X」的方式重新进来？如果能，说明只修了症状。

| 红线 | 补丁级修法（拒绝） | 本方案的机制级修法 |
| --- | --- | --- |
| R1 | 给 profile 三个 handler 补 owner 判断 | 补授权**走 choke point**，并立**授权路由门**：整包零授权 = gate 失败 |
| R2 | 改掉密码常量 | system 账号**从构造上不可登录**（哨兵 hash + Login 层拒绝） |
| R3 | 校验 redirect | 白名单 + **拆掉 CSP `unsafe-inline`**，让这一类 bug 有纵深兜底 |
| R4 | JWT 压到 15 分钟 | **撤销权威唯一化**：JWT 带 session_id，JWT 分支也过 session 校验 |
| D6 | 加个 `.catch` | 失败**禁写**（load-error 态）+ 保存走 **OCC**，从共享层堵死盲写 |

## 1. 授权路由门（本波最重要的新建件）

### 1.1 形态

Go 测试 `pkg/api/authz_route_gate_test.go` + 清单 `pkg/api/testdata/authz_routes.tsv`。
以测试形态存在，天然被 `make gate` 的 `go test ./...` 收编；**不新增脚本、不碰
workflow**（符合 CI 搁置裁决）。

### 1.2 构造（吸取 02 §2.1 的教训）

必须点亮全部条件注册分支，否则门会在 agent/cody/routine 那 54 条路由上瞎掉：

```go
db     := in-memory sqlite            // 非 nil，否则 runtimeconfig.Effective() panic
neo4j  := &neo4jClient.Client{}       // 非 nil，否则 registerAgentRuntime early-return
cfg.Generation.DeepSeekAPIKey = "..." // 非空，否则 providerRegistry.Len()==0 早退
```

门自带**自我保护断言**：枚举出的路由数低于地板（322）即失败，防止未来某次重构让门
静默变瞎、却依然「通过」。

### 1.3 三条断言

**A. 双向对账**（不重蹈 OpenAPI 单向门的覆辙）
- 引擎有、清单无 → **FAIL**：新路由未分类。报错信息直接给出待粘贴的清单行。
- 清单有、引擎无 → **FAIL**：路由被删或门变瞎，清单必须同步。

**B. 分类强制**：每条路由必须显式归入四类之一——
- `owner`：资源作用域，**必须**做归属判定
- `authenticated`：任何登录用户皆可（如「列出我自己的项目」「新建项目」），无 per-resource owner
- `public`：**故意**匿名开放（须在清单里写明理由）
- `system`：health / metrics / ready

**C. 整包零授权禁令**（← 这条专杀 profile 那一类）
任何**含 ≥1 条 `owner` 路由**的 handler 包，其包内非测试源码**必须**出现至少一处
授权调用。用 `go/ast` 扫 `CallExpr → SelectorExpr`，识别：`authz.Can`、
`assets.CanRead`、`assets.CanMutate`、`assets.Scope*`。**一处都没有 → FAIL。**

> 诚实声明（写进门的注释）：断言 C 证明的是「该包做了授权决策」，**不是**「每条路由
> 都授权正确」。后者由针对性 IDOR 回归测试证明。门负责挡住**整类**遗漏，不负责证明
> 每条路由的正确性——不夸大门的能力。

### 1.4 第二波的棘轮接口

清单额外记录每个 `owner` 包当前用的机制。**仍未收敛到 `authz.Can` 的包数**写入
`.github/authz-legacy-floor`，只降不升。第二波五轨收敛靠这个数字驱动到 0。

## 2. R1 profile 授权（对照 upload 模块，逐字同构）

- `Repository` 加 `FindProjectByID(ctx, uuid.UUID) (*models.Project, error)`（照抄
  `pkg/api/upload/repository.go` 的 seam）。
- `Service` 三个方法签名收 `userID uuid.UUID`；先 `FindProjectByID` → 再
  `authz.Can(authz.User(userID), Action, authz.Owned(project.OwnerID))` → 不过则
  `ErrNotAuthorized`。Upload=`ActionWrite`，List/GetHotspots=`ActionRead`。
- `Handler` 走 `middleware.GetUserID(c)` + `uuid.Parse(c.Param("id"))`。
- **错误映射**：`ErrProjectNotFound` 与 `ErrNotAuthorized` **一律返回 404**，避免
  攻击者用 403/404 差异枚举他人 project 是否存在。
- **顺带根治**：`service.go` 里手写的 `uuidFromString` 十六进制解析器**非法输入静默
  返回零值 UUID**（会把 profile 挂到 nil project 上）。改用 `uuid.Parse` 并在 handler
  层就拒绝非法 id。这是同一函数暴露出的第二个缺陷，一并根除。

## 3. R2 system 账号从构造上不可登录

- `models.User` 加列 `IsSystem bool`（`gorm:"not null;default:false;index"`）。
- 删除 `publicCodyUserPassword` 常量。建号时 `PasswordHash` 置**随机生成后即丢弃**的
  哨兵值（非合法 bcrypt hash → `CompareHashAndPassword` 恒错），`IsSystem = true`。
- `auth.Service.Login`：`user.IsSystem` → 直接 `ErrInvalidCredentials`（**不泄露账号
  存在性**）。两道锁：即使将来有人误给 system 账号写了合法 hash，Login 层仍拒。
- **迁移 0132**：加列 + 把既有 public Cody 账号 (`...0000a1`) 标记为 system 并**轮换其
  PasswordHash 为哨兵值**——已部署环境的存量凭证当场作废。

## 4. R4 撤销权威唯一化（根本解，非缩短 TTL）

**根因**不是 JWT 太长，是**两套凭证有两套撤销语义**。缩到 15 分钟只是把窗口改小，
「立即撤销」这条审计控制项照样过不了，且属于纪律禁止的「降级糊弄」。

- `authResponse`：**调换顺序**——先 `createSession` 拿到 `session.ID`，再
  `generateToken(user, session.ID)`，把 `session_id` 写进 JWT claims。
- `middleware.AuthWithSession`：JWT 分支解析成功后，**取 claims 里的 session_id 过
  session 有效性校验**（新增 `ValidateSessionID`）；无 `session_id` 或 session 已撤销
  → 401。撤销权威从此**只有一个**：`user_sessions` 表。
- JWT TTL 一并缩短（纵深防御，不是主修）。
- **存量 JWT 无 session_id → 一律 401**：fail-closed。这会让所有既有登录态失效、需重新
  登录——这是安全修复的必然代价，**也正是「撤销真的生效」的证明**。见第 7 节 P 级治理。

## 5. R5 / R6 / R7 / R8

- **R5**：`GetOrCreateConversationByID` found 分支强校验
  `conv.UserID == userID && conv.Surface == surface`；不匹配则**视同未找到**（降级新建
  单轮会话），既堵 IDOR 又不泄露「该 UUID 存在」。
- **R6**：新增 `llmGenerationRateLimit`（`RateLimitByUserOrIP`），挂到 generation /
  drawchat / doccreation / studio-edit / agent chat 等生成类端点。
  **每日 token 配额不在本波**（需 per-user token 记账），如实记在交付文档，不假装完成。
- **R7**：`internal/database/postgres.go` 的 `LogMode` 按环境取值——默认 `Warn`，仅在
  显式 `CS_SQL_DEBUG=1` 时才 `Info`。这切断**急性泄露向量**（secret 进日志管道）。
  **secret 落库加密不在本波**（需密钥管理），如实标注为第二波项。
- **R8**：`engine.NoRoute` / `engine.NoMethod` 注册显式 JSON 处理器，返回正确的
  404 / 405 + error envelope 契约字段。

## 6. 前端 R3 + D6

- **R3 redirect**：新增 `safeRedirect(raw)`——仅接受以 `/` 开头、且**非** `//`、
  **非** `/\` 的站内相对路径；其余一律回退 `/codesets`。（`//` 与 `/\` 是协议相对
  URL，浏览器会当外部域处理，是开放重定向的经典绕过。）
- **R3 CSP**：`next.config.js` 去掉 `script-src` 的 `'unsafe-inline'`。
  **风险**：可能打断 Next.js 水合。**必须真实浏览器验证**（frontend-verify skill：
  截图 + console error 门禁），不得以 build 通过替代。若水合确实依赖内联脚本，走
  nonce 方案，**不接受退回 `unsafe-inline`**。
- **D6 数据丢失**：
  - `StudioShell`：`getContent` 补 `.catch` → 置 `loadError` 态 → **禁用写路径**
    （autosave 与编辑器双双失效）+ 渲染可见错误态与重试。
  - `realStore.saveContent`：带 base revision 做 OCC；服务端版本不匹配则拒绝写入并
    提示，**绝不盲覆盖**。
  - 收口位置在**共享层**（StudioShell / realStore），不在调用点逐个打补丁——遵守
    「同一问题翻车回共享组件做根本解」。

## 7. P 级治理：风险 / 灰度 / 回滚 / 监控

| 项 | R4 JWT 收敛（最高风险） | R2 账号轮换 | R1/R5 授权补丁 |
| --- | --- | --- | --- |
| **风险** | 存量 JWT 全失效，**全体用户需重新登录**；任何依赖长效 JWT 的路径被打断 | 前端匿名 Cody 取 token 路径若依赖该账号密码则中断 | additive（只增校验），风险低 |
| **灰度** | 先观测 `session_id` claim 签发率与 401 曲线，再切 fail-closed | 先在隔离栈验证匿名 Cody 全流程，再部署 | 无需灰度 |
| **回滚** | 保留 feature flag：middleware 的 session 校验可一键摘除，退回旧行为 | 迁移可逆（哨兵 hash 可重置） | 摘掉 authz 调用即回滚 |
| **监控** | 401 rate、token refresh failure、撤销生效延迟 | 匿名 Cody 会话创建成功率 | profile 跨 owner 拒绝计数 |

**其余监控观察点**：LLM 端点 per-user 速率与 429 计数、login redirect 拒绝计数、
error-envelope 状态码分布（确认 4xx 不再是 200）。

## 8. 实施顺序（红→绿，先立门再修洞）

1. **先建授权门** → 它必须**当场因 profile 而 FAIL**（红）。门先证明自己抓得住。
2. R1 profile 授权 → 门转绿。
3. R5 → R8 → R7 → R6（后端低风险项）
4. R2（含迁移 0132）
5. R4（P 级最高风险，单独 commit，单独验证）
6. 前端 R3 + D6
7. 全量验证：`make gate` + 真实 endpoint + 真实浏览器 + studio ST smoke
