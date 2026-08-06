# 04 部署与验证

## S1 已验证（tracer bullet）

| 项 | 方法 | 结果 |
| --- | --- | --- |
| 编译 | `next dev` 编译 `/`（含 Cody/CodyParrot/store） | ✓ Compiled / 200，无错误 |
| 类型 | `tsc --noEmit`（全 web/app） | exit 0，零错误；删字段未漏破坏 |
| 四形态渲染 | puppeteer 真机 `/`：栖木→bar→panel | ✓ 形态切换正常（浅色主题自适应） |
| **回收无残影** | puppeteer 抓 ESC 回收最早帧（30/40/120ms） | ✓ shell 正常收缩、鹦鹉恒小尺寸，**无巨型残影**（对比 bug 图修复） |
| 无 JS 报错 | puppeteer console 监听 | 仅 1 条预期 401（无后端聊天），无 page/JS error |
| 退场无残留 | grep AdvisorWidget/Icon/旧 store 字段 | CLEAN，无悬挂引用 |

## 真后端流式验证（隔离 frontend → 主后端）

**背景阻塞**：主 server 容器 `DEEPSEEK_API_KEY` 为空、`.env` 仅 S3 变量——LLM 凭证不在 env/.env/容器任何处。故真 LLM 流式回复需凭证（用户侧）。

**方案（用户定）**：隔离 Cody frontend 容器 → 复用运行中真后端 :8080（CORS `*`），不动主 frontend/compose，`--rm` 可随手清。

- 镜像：`code-scalpel:cody`，`NEXT_PUBLIC_API_URL=http://192.168.67.3:8080`（build-time inline）。
- 运行：`docker run -d --rm --name cody-verify-frontend -p 3300:3000 ...`，host 端口 3300（避开主 3000 / dev 3100）。
- 验证：浏览器 192.168.67.3:3300 登录 → 唤出 Cody → 发消息，观察请求发出 + SSE 消费/渲染。

> 说明：前端 SSE 消费逻辑（store sendMessage/stream）与旧 advisor 逐字节相同、本已验证；本步是端到端再确认 Cody 集成。LLM 回复内容取决于后端是否配 key（无 key 时见后端 hint/error，亦能确认请求链路通）。

### 结果 ✅ 端到端通过（隔离栈，真后端）

`docker run -d --rm --name cody-verify-frontend -p 3300:3000 -e NEXT_PUBLIC_API_URL=http://192.168.67.3:8080 ... code-scalpel:cody`（镜像 347MB，build exit 0；:3300→200，主后端 :8080/health→200）。

puppeteer 真实路径（登录 admin@codescalpel.local → /codesets → 唤出 Cody → 发「你好，做个自我介绍」）：

| 链路 | 结果 |
| --- | --- |
| 登录 | `200 POST /api/v1/auth/login` |
| 发消息 | `202 POST /api/v1/advisor/chat`（会话创建） |
| SSE 流 | `200 GET /api/v1/advisor/stream/{session}`（CORS 预检 204） |
| Agent 工具 | 渲染出 `list_projects` 工具调用 |
| **真 LLM 流式回复** | Cody 面板 MarkdownView 渲染出完整回复「你好！👋 我是 Code Scalpel 平台的高级顾问助手…架构洞察/个性化服务/我的工作风格」 |
| 形态 | bar 提交后自动展开 panel；非模态（codesets 页透出） |

**结论**：Cody 前端在真后端上**端到端跑通**——请求链路（chat→stream）、SSE 消费、Markdown 流式渲染、bar→panel 自动展开全部正常，并见真实 LLM 流式回复（症状级，非模拟）。主后端实有可用 LLM 凭证（来源非 env，不影响结论）。

> 截图：`/tmp/verify-bar.png`（居中横条）、`/tmp/verify-panel2.png`（流式回复面板）。隔离容器 `cody-verify-frontend` 在 `192.168.67.3:3300`，`--rm` 可随手 `docker stop` 清除，全程未碰主栈（3000/8080/compose/.data）。

## 公共客服 / 专属管家 双模式（隔离全栈，真后端 + 公共端点）

后端公共端点（codex 实现 → Claude review + `go build ./...` exit 0）+ 前端双模式。建隔离**全栈** `cody-verify`（postgres 5633 + minio 9200 + server 8380[挂主仓 .api_key 取 LLM 凭证] + frontend 3300，cody-* / .data-cody，**不碰主栈**）：

| 模式 | 路径 | 结果 |
| --- | --- | --- |
| **未登录·公共客服** | 落地页 unauth | placeholder=公共文案；`202 POST /advisor/public/chat` + `200 GET /advisor/public/stream/…`；真 LLM 产品介绍回复「Code Scalpel 是…代码分析/架构洞察/文档查询…无需登录即可了解核心能力」；无项目工具 ✓ |
| **登录·专属管家** | 登录 → /codesets | `202 POST /advisor/chat` + `200 GET /advisor/stream/…`（**非 public**）；调 `list_projects` 答「您目前共有 7 个项目」带表格 ✓ |

**结论**：双模式端到端通过——匿名链路真 LLM 产品客服、登录链路全工具管家，互不串台；后端改动未破坏登录链路（回归通过）。

> 隔离栈 `docker compose -p cody-verify -f deployments/docker-compose.cody-verify.yml`，访问 192.168.67.3:3300，`down` 即清，全程未碰主栈 3000/8080/.data。

## 待补验证（随 S2-S5）

- S2 全屏历史侧栏功能 parity；S3 窄屏底部 sheet；S4 i18n；S5 位置持久 + 删 spike 后再跑一次 `next build` 全量。
