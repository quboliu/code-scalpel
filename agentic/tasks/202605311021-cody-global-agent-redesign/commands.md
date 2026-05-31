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

> 注：凭证查验只看变量名/SET-empty，绝不 echo 值（守凭证纪律）。codex 后台均 `< /dev/null`。
