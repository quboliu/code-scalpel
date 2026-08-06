# 04 验证：真实 endpoint / 真实浏览器症状级验收

- **task-id**：202607120521-security-stopgap-authz-gate
- **纪律**：绝不模拟。全部打真实部署栈（直连 `:8080`、边缘 `:8000`、真实 Chromium）。

## 1. 后端红线验收（真实 endpoint，攻击者/admin 真实账号）

部署后用全新注册的攻击者账号 B 与 admin 账号逐条武器化验证：

| 红线 | 验收动作 | 期望 | 实测 |
| --- | --- | :---: | :---: |
| R1 | 攻击者 B 打他人 project `/profile/list` | 404 | **404 ✓** |
| R2 | 用源码泄露的明文密码登录 `anonymous@public.local` | 401 | **401 ✓** |
| R4 | 撤销全部会话后，同一 JWT 打 `/auth/me` | 401 | **401 ✓**（撤销请求 204；撤销前 200） |
| R6 | LLM 端点 `/agent/ask` 连打 12 次 | 触发 429 | **`202 202 202 429×9` ✓**（burst 3 后转 429） |
| R8 | 未注册路由 GET | 404 | **404 ✓** |
| R8 | 方法不允许 `DELETE /auth/login` | 405 | **405 ✓**（需 `HandleMethodNotAllowed=true`，见下） |
| R9 | 攻击者 PUT `/agent/provider-bindings` | 403 | **403 ✓** |
| R9 | 攻击者 PUT `/agent/config/generation`（含 api_key） | 403 | **403 ✓** |
| R9 | 攻击者 PUT `/agent/flags` | 403 | **403 ✓** |

**R5**（会话 IDOR）：源码级修复 + 无 IDOR 单测覆盖（found 分支强校验 owner+surface）。

## 2. 零功能损失验收（防「一刀切全拒」式假修复）

| 项 | 期望 | 实测 |
| --- | :---: | :---: |
| admin 正常登录 | token 有效 | **✓** |
| admin PUT `/agent/flags` | 200 | **200 ✓** |
| owner 读自己 project 的 `/profile/list` | 200 | **200 ✓** |
| 边缘 BFF `:8000/api/auth/login` | 200 | **200 ✓** |

## 3. 前端 R3 验收（真实 Chromium，非模拟）

针对性 puppeteer 脚本，走真实登录链路：

| 项 | 期望 | 实测 |
| --- | --- | :---: |
| CSP 是否打断 Next.js 水合 | 表单可交互、登录成功 | **interactive=true，落 /codesets ✓** |
| CSP 违规 | 无 | **cspViolations=[] ✓**（修 `__cs-config.js` nonce 后） |
| `?redirect=javascript:...` 认证后 | 不弹 dialog、不执行脚本 | **dialogFired=false, titlePwned=false ✓** |
| `?redirect=https://attacker.example` | 不外跳 | **最终落站内 /codesets ✓** |
| `script-src` 是否已去 `'unsafe-inline'` | 是 | **✓**（响应头确认，nonce 每请求变化） |

**过程中真实浏览器抓到一个 `build 通过` 掩盖不了的缺陷**：首轮验证 CSP 违规拦掉了
`__cs-config.js`（外部 script，`strict-dynamic` 禁用了 `'self'` 主机白名单）。给该 script
标签补 nonce（layout 从 `x-nonce` 请求头读）后复验清零。**这正是「不得用 build 通过替代
症状级验证」的活案例。**

登录页截图视觉确认：CSP 收紧后布局/导航/表单/样式无退化。

## 4. R7 验收（日志泄露管道）

部署后翻真实容器日志：**已无任何 SQL 输出**。
过程发现只降 LogMode 到 Warn 是**假修**——Warn 级别在慢查询/出错时仍内插参数值打印
SQL。改用 `ParameterizedQueries: true`（参数值永不渲染）才根治，已在部署日志确认。

## 5. 授权路由门自证（本波最重要的机制）

- 门建成即**红**，精确抓出 6 条：3 条 profile（已知 R1）+ 3 条 admin（**新发现的 R9**）。
- R9 是门交出的第一个洞——第五版评审的人工五路扫描漏了它。
- 逐条修复后门转**绿**：322 条路由全部分类（299 owner / 11 authenticated / 6 admin /
  4 public / 5 system），双向对账 + 整包零授权禁令 + 身份必要条件三断言全过。
- 门自带地板断言（routeFloor=322）：防止未来某次重构让门静默变瞎。

## 6. 门禁与测试全绿

| 门 | 结果 |
| --- | --- |
| 后端 `make gate` | **OK**（覆盖率 45.9% > floor 45%；vet/lint/build/naming/openapi 全过） |
| 后端全量 `go test ./...` | **全绿** |
| 前端 `tsc --noEmit` | **通过** |
| 前端 `vitest`（127 files / 673 tests） | **全绿** |
| 前端 `next lint` | **通过**（仅既有 warning） |
| studio ST smoke（真实栈 + 真实 LLM，4 条 @smoke） | **4 passed ✓** |

## 7. 回归钉子清单（修复后保留为长期防线）

- `pkg/api/authz_route_gate_test.go` —— 授权路由门（新路由无授权即 fail）
- `pkg/api/llm_cost_gate_test.go` —— LLM 成本表不许静默漂移
- `pkg/api/profile/idor_regression_test.go` —— 6 条 profile 跨租户 IDOR
- `pkg/api/middleware/jwt_revocation_test.go` —— 5 条 JWT 撤销（含 mutation 验证会红）
- `pkg/api/agent/config_handler_test.go::TestPlatformConfigWrites_RequireAdmin` —— R9 提权
- 前端 `safeRedirect.test.ts`（22 条攻击向量）+ `loadFailureNoOverwrite.test.tsx`（D6，
  已 mutation 验证：摘掉闸门时精确复现「1 次空写覆盖」）
