# commands —— Cody 全局智能体重设计

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `git worktree add -b feat/assistant-redesign ../feat/assistant-redesign main` | 建隔离 worktree | 成功（前置会话） |
| 2 | `npm install motion`（web/app） | 引入动画底座 motion 12.40 | 成功 exit 0 |
| 3 | `codex exec gpt-5.3-codex-spark`（动画选型 + spike 审核） | 与 codex 商议/审核，Claude 把关 | 成功 exit 0，结论合并 |
| 4 | `next dev -p 3100 -H 0.0.0.0`（web/app） | spike 真机预览 | 成功，192.168.67.3:3100 |
| 5 | puppeteer-core + /usr/bin/chromium 抓帧 | 验四形态 + 回收无残影（30/60/120ms） | 成功，残影已除 |
| 6 | `tsc --noEmit`（web/app） | S1 全量类型检查 | exit 0，零错误 |
| 7 | `curl localhost:3100/`（编译 + Cody 渲染） | S1 真机视觉验证 | HTTP 200，无 JS 报错（仅预期 401=无后端聊天） |
| 8 | `git commit`（be1bbae 设计+spike / 22e1c9a S1 实施） | 阶段提交 | 成功，2 commit |
| 9 | `docker images / docker ps / docker inspect codescalpel-server` | 摸隔离部署前置（镜像/运行栈/LLM env） | 主栈在跑；server DEEPSEEK_API_KEY 为空 |
| 10 | `docker build --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8080 -t code-scalpel:cody web/app` | 建隔离 Cody frontend 镜像指向主后端 | exit 0，镜像 347MB |
| 11 | `docker run -d --rm --name cody-verify-frontend -p 3300:3000 ... code-scalpel:cody` | 隔离容器（不碰主栈，可随手清） | :3300→200 |
| 12 | puppeteer 真实路径（登录→唤出 Cody→发消息）抓 /advisor 网络 + 截图 | 真后端端到端症状级验证 | ✅ chat 202 / stream 200 / 真 LLM 流式回复渲染 |

### 页面感知 + 动作桥（06）

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 13 | `codex exec --model gpt-5.3-codex-spark -c model_reasoning_effort=xhigh`（后台 `< /dev/null`） | 派 codex 做 4 处 Go 后端改动（按 codex-backend-spec.md） | exit 0，diff 经 Claude 逐条 review 正确 |
| 14 | `git diff pkg/agent/... pkg/api/advisor/...` | review codex 后端产出 | 改动符合规格，无越界 |
| 15 | `/usr/local/go/bin/go build ./...`（host） | 后端全量编译 | exit 0 |
| 16 | `npx tsc --noEmit`（web/app） | 前端类型检查 | 初次报 named-capture-group 不兼容 → 改位置捕获后 exit 0 |
| 17 | `docker build -f deployments/docker/Dockerfile.server -t code-scalpel-server:cody .` | 重建 server:cody | 初次因 `.data-cody` 权限失败 → 补 .dockerignore 后 exit 0 |
| 18 | `docker build --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8380 -t code-scalpel:cody web/app` | 重建 frontend:cody | exit 0 |
| 19 | `docker compose -p cody-verify ... up -d --force-recreate server frontend` | 隔离栈拉新镜像 | server/frontend Recreated |
| 20 | `curl POST /api/v1/advisor/public/chat -d '{...page_context...}'` + SSE | 后端 API 症状级验证：page_context 注入 | session 返回；SSE 真 LLM 答「这个页面展示代码结构图谱」（用到 page_context） |
| 21 | `node scripts/cody-page-awareness-smoke.mjs`（puppeteer + chromium，真登录） | 浏览器端到端症状级验证 | 7/8 PASS（唯一 FAIL=无关静态资源 404）：感知 Q&A + 动作桥导航均成功 |

> 注：凭证查验只看变量名/SET-empty，绝不 echo 值（守凭证纪律）。codex 后台均 `< /dev/null`。
> 截图：/tmp/cody-smoke-shots/03-awareness-answer.png（感知 Q&A）、04-after-action.png（动作桥导航到 files）。
