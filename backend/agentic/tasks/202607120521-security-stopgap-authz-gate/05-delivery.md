# 05 交付：安全止血第一波 + 授权路由门

- **task-id**：202607120521-security-stopgap-authz-gate
- **分级**：P 级 | **状态**：已闭环，两仓已部署并真实验收

## 一句话结论

评审的 8 条红线全部关闭并做成回归门禁；过程中新建的**授权路由门**当场额外揪出评审
漏报的一个 P0 提权洞（R9）；数据销毁 bug（D6）从技术债提级修复。全部走真实 endpoint /
真实浏览器验收，非模拟。

## 已完成项

### 核心机制（本波的真正交付物）
- **授权路由门** `pkg/api/authz_route_gate_test.go`：枚举全部 322 条路由，双向对账 +
  分类强制 + 「整包零授权」禁令。焊进 `make gate`（Go 测试形态，不碰任何 workflow，
  符合 CI 搁置裁决）。这是仓库此前唯独缺失的那道门——命名冻结、覆盖率棘轮、OpenAPI
  漂移都有了，唯独没有授权门，而它恰是 profile P0 那一类的对症之门。

### 8 条红线 + 1 条门发现的洞
- **R1** profile IDOR → 走 `authz.Can` choke point（非 bespoke），三端点补授权 + 404
  防枚举；顺带根除手写 `uuidFromString`（非法输入静默返回零值 UUID）。
- **R2** 硬编码密码 → system 账号**从构造上不可登录**：随机丢弃哨兵 hash + Login 层拒
  system；迁移 0132 轮换已部署环境的 Cody 凭证。发现 platform 账号本就用正确写法，
  坐实「一处做对一处做错，必须机制强制」。
- **R3** 登录 XSS + 开放重定向 → `safeRedirect` 站内白名单 + CSP 拆 `unsafe-inline` 改
  per-request nonce（middleware 下发，`strict-dynamic` + `wasm-unsafe-eval`）。
- **R4** JWT 架空撤销 → **撤销权威唯一化**（非缩 TTL）：JWT 带 session_id，中间件双路径
  都过 session 校验；存量无 session_id 的 JWT fail-closed。带回滚闸门（validator=nil）。
- **R5** 会话 IDOR → found 分支强校验 owner+surface，不匹配降级新建。
- **R6** LLM 零限流 → `LLMRateLimit` choke point（声明表驱动，8 端点），0.2rps/burst3。
- **R7** secret 入日志 → GORM `ParameterizedQueries:true`（参数值永不渲染）+ Warn 级别。
- **R8** 4xx→200 → 显式 NoRoute/NoMethod + `HandleMethodNotAllowed=true`。
- **R9**（门发现，评审漏报）→ 6 条平台全局配置写入端点（含写 LLM api_key/base_url 的
  `/agent/config/generation`）新增 admin 概念（`users.is_admin` + `AdminChecker` +
  `ADMIN_EMAILS` 幂等对账），fail-closed。

### D6 数据销毁（技术债提级第一波）
- StudioShell `getContent` 失败置 `load-error` 态；写闸门下沉到 `persistContent`（4 条写
  路径的唯一出口），加载失败即禁写；错误态 UI + 重载按钮。mutation 验证过：摘掉闸门
  测试精确复现「1 次空内容盲写覆盖」。

## 未完成项（如实标注，属第二波，非本波遗漏）

- **runtime_configs secret 落库加密**：本波只切断日志泄露管道，secret 仍明文落库；落库
  加密需引入密钥管理，列第二波。
- **LLM 每日 token 配额**：本波只做限流（成本急性止血），配额需 per-user token 记账体系
  （generation/artifact run 目前无 token 字段），列第二波 Run Control Plane。
- **授权五轨收敛**：门的 allowlist 从碎片化现状起步；`authz.Can` 目前覆盖 10/26 子模块，
  五轨（authz.Can / assets.CanRead / assets.Scope / 裸 SQL / 手写比较）收敛到单轨列第
  二波，靠门的 legacy-floor 棘轮驱动到 0。
- **style-src `unsafe-inline`**：本波只拆 script-src 的；style 注入危害面小，列第二波。

## 部署与回滚

- 两仓已 build + 部署到 live docker stack，server/frontend 均 healthy。
- 迁移 0132（账号安全）+ 0133（admin 对账）已在真实库应用，日志确认 Cody 凭证已轮换。
- **回滚点**：R4 的 `jwtSessionValidator` 传 nil 即退回旧行为；R9 摘 `WithAdminChecker`；
  R1/R5 授权补丁 additive（摘校验即回滚）；迁移只加列可逆。

## P 级治理落点

风险/灰度/回滚/监控见 `03-design.md` 第 7 节。最高风险项 R4 已按「先观测再切」验证：
撤销后 JWT 立即 401、正常会话不受影响，存量 JWT 失效（用户需重新登录）是预期代价。

## 尚未执行

- **提交**：按纪律 commit 正文用华文、`type(scope):` 前缀英文、footer 带 task-id 三处一致
  —— 待用户确认后提交（用户未要求自动提交）。
