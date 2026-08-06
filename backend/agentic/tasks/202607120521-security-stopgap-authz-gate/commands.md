# commands.md —— 命令与工具调用记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | grep/read profile/cody/auth/login 源码 | 独立复核 R1–R8 八条红线 | 8 条全部源码坐实 |
| 2 | `go test -run TestProbeRoutes*`（临时探针） | 验证 `engine.Routes()` 可枚举 + 需活依赖点亮 agent/cody/routine | nil 依赖 268 条，补依赖 322 条 |
| 3 | AST 普查 authz.Can/assets.*/裸 SQL/手写比较 | 测绘授权碎片化 | profile 唯一整包零授权 |
| 4 | `go test ./pkg/api/ -run TestAuthzRouteGate` | 授权门自证 | 建成即红抓 6 条（profile 3 + admin 3=R9） |
| 5 | `go test ./pkg/api/profile/` | R1 IDOR 回归 | 6 条全绿 |
| 6 | `go test ./pkg/api/middleware/ -run TestJWT` | R4 撤销回归 | 5 条全绿 |
| 7 | `go test ./pkg/api/ -run TestLLMCost` | R6 成本表自检 | 2 条全绿 |
| 8 | `go test ./...`（后端全量） | 回归 | 首轮 6 处红（手写 users DDL fixture 未跟新列 + admin 门），逐一修正后全绿 |
| 9 | `make gate` | 后端本地质量门 | OK，覆盖率 45.9% > floor 45% |
| 10 | `docker compose build/up server` ×3 | 部署（含 405 修、R7 参数化日志修） | server healthy |
| 11 | curl 真实 endpoint（攻击者/admin 账号） | R1/R2/R4/R6/R8/R9 武器化验收 | 全部符合期望 |
| 12 | curl 零功能损失验收 | admin/owner/BFF 正常路径 | 200 全通 |
| 13 | `npm run build` + `tsc` + `vitest`（127f/673t）+ `next lint` | 前端全量 | 全绿 |
| 14 | puppeteer R3 脚本（真实 Chromium） | CSP 水合 + XSS + 开放重定向 | 抓出 `__cs-config.js` CSP 违规 → 补 nonce → 复验清零 |
| 15 | `docker compose build/up frontend` ×2 | 前端部署（含 nonce 修） | frontend running |
| 16 | puppeteer 登录页截图 + Read 看图 | 视觉确认无退化 | 布局/表单/样式正常 |
| 17 | `npm run test:st:smoke` | studio 改动门禁（真实栈+真实 LLM） | 4 passed |

失败/踩坑记录：
- probe 用 nil 依赖建门 → agent/cody/routine 54 条路由不注册（early-return），R2/R5 恰在其中。改用 sqlite+neo4j stub+假 provider 凭证点亮全部分支。
- stash 验基线时未带 untracked → 结论无效；改 `stash --include-untracked` 得干净基线，坐实 doccreation 红是我改的（手写 users DDL fixture 缺新列）。
- D6 测试首版用 textarea/fireEvent → 假绿（CodeMirror 是 contenteditable）。改用 `EditorView.findFromDOM` 驱动真实 CM 文档；mutation 验证（摘闸门→变红）确认测试有效。
- R7 只降 LogMode 到 Warn 是假修（Warn 仍在出错时内插参数打 SQL）→ 改 `ParameterizedQueries:true`。
- R8 注册 NoMethod 不够 → gin `HandleMethodNotAllowed` 默认 false，405 仍走 404。
- R3 CSP 拆 unsafe-inline 后 `__cs-config.js` 被拦 → layout 从 x-nonce 补 nonce。
