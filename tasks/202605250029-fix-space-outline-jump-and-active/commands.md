# 命令与工具记录

## 文档信息

- Task ID: 202605250029-fix-space-outline-jump-and-active
- 日期: 2026-05-25

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 生成 task-id 时间戳 | ✅ 202605250029 |
| 2 | `git status / log / worktree list` | 确认 main 分支干净 + 已有 worktree | ✅ 干净 |
| 3 | `grep -ril outline\|大纲 web/app/src` | 定位 outline 相关源文件 | ✅ 找到 3 处 |
| 4 | `curl -sS http://192.168.67.3:3000/codesets/.../space` | 探测目标 URL | ✅ 200，重定向到 /login |
| 5 | `grep extractMarkdownHeadings / headingPrefix` | 找全用法 | ✅ 仅 SpaceOutline + page.tsx 使用 |
| 6 | `Read SpaceShell / space-outline / markdown-headings / MarkdownEditor / MarkdownView / markdown-components / page.tsx` | 现状分析 | ✅ 定位 6 个 bug 点 |
| 7 | `node /tmp/repro-outline.mjs` | puppeteer 复现 Live 模式点击 outline noop | ✅ scrollChanged=false 写入 /tmp/repro-outline.json |
| 8 | `node /tmp/repro-outline-modes.mjs` | Read/Split 模式 anchor id 对齐情况 | ✅ Read/Split 有 id 但缺 prefix；Live 全部 id=null |
| 9 | `git worktree add -b fix/space-outline-jump-and-active ../fix/space-outline main` | 为 codex 准备隔离 worktree | ✅ 创建成功 |
| 10 | `LABEL=before-main node /tmp/verify-outline.mjs` | baseline：3 模式 click + scroll 高亮 | ✅ 全部失败（before-main.json） |
| 11 | `codex exec --sandbox workspace-write -C ../fix/space-outline "$(cat /tmp/codex-prompt-outline.md)"` | 派 codex 按 03-design.md 实施 v1 | ✅ 4 文件改动，npm build/test 通过 |
| 12 | `cd web/app && npm run build && npm run test && npx tsc --noEmit` | 静态检查 | ✅ build/test 通过；既有 services-i18n tsc 错误与本次无关 |
| 13 | `DOCKER_BUILDKIT=1 docker build -t code-scalpel:fix-outline .` | 临时镜像 | ✅ 342MB |
| 14 | `docker stop codescalpel-frontend && docker run --rm --name codescalpel-frontend-fix -p 3000:3000 ... fix-outline` | 临时容器上线到 :3000 | ✅ http=200 |
| 15 | `LABEL=after-fix node /tmp/verify-outline.mjs` | v1 修复验证 | ⚠️ Read/Split 通过，**Live 仍 scrollChanged=false** |
| 16 | `node /tmp/diag-live-click.mjs` | 诊断 Live 失败根因 | ✅ DOM hasIdAttr=false → PlateElement 不透传 id 是真因 |
| 17 | `grep -A 30 'var PlateElement' .../@udecode/plate-core/dist/react/index.mjs` | 看 PlateElement 源码 | ✅ 确认只 spread useNodeAttributes() |
| 18 | Claude 手动 patch markdown-components.tsx：useLayoutEffect + ref 写 id | 修补 v2 | ✅ 同时修 PlateElement `as` 类型问题（cast as any） |
| 19 | `cd web/app && npm run build` | 重跑 build | ✅ 通过 |
| 20 | `DOCKER_BUILDKIT=1 docker build -t code-scalpel:fix-outline .` | 重建镜像 | ✅ 342MB |
| 21 | `docker stop codescalpel-frontend-fix && docker run --rm ...` | 重启容器 | ✅ http=200 |
| 22 | `LABEL=after-fix-v2 node /tmp/verify-outline.mjs` | v2 修复验证 | ✅ 3 模式全部 scrollChanged=true |
| 23 | `node /tmp/verify-live-mid-scroll.mjs` | Live 模式 id 注入 + 中部滚动联动验证 | ✅ 14/14 H1-H6 有 id；中部 scrollTop=3235 active="4.1 核心包调用热点" |
| 24 | `git add / commit / push`（worktree） | 闭环提交 | _待执行_ |
| 25 | `git merge fix/space-outline-jump-and-active`（main） | 合并到 main | _待执行_ |
| 26 | `docker compose up -d --build frontend` | 重建 latest 镜像，恢复 daemon-managed 容器 | _待执行_ |
| 27 | `docker rmi code-scalpel:fix-outline` + `docker image prune -f` | 清理试错镜像 | _待执行_ |
