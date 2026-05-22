# 命令与工具记录

## 文档信息

- Task ID: 202605212222-menu-label-rename
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 获取 task-id 时间戳与日期 | ✅ 输出 `202605212222` 与 `2026-05-21` |
| 2 | `git status --short --branch` | 检查工作区 | ✅ 当前分支 `feat/ui-upgrade`，工作区初始干净 |
| 3 | `rg -n "layout\\.codesets\|layout\\.docCollections\|layout\\.graphTemplates\|layout\\.agentWorkbench\|home\\.nav\\...."` | 定位菜单文案 i18n key | ✅ 找到 dashboard 与首页菜单 key |
| 4 | `mkdir -p docs/change/202605212222-menu-label-rename` | 创建任务目录 | ✅ 成功 |
| 5 | `apply_patch` | 创建需求、交付和命令记录文档 | ✅ 写入成功 |
| 6 | `sed -n ... web/app/src/lib/i18n.tsx` | 查看英文与中文菜单文案上下文 | ✅ 确认文案集中在 i18n 文件 |
| 7 | `apply_patch` | 修改首页与 dashboard 顶级菜单 i18n 文案 | ✅ 写入成功 |
| 8 | `ps -eo pid,ppid,cmd \| rg "(next\|node\|uvicorn\|gunicorn\|fastapi\|vite\|3000\|3002)"` | 排查 3000 与 3002 运行进程 | ✅ 确认 3000 为 Docker 生产前端，3002 为本地 Next dev |
| 9 | `rg -n "NEXT_PUBLIC\|API\|BACKEND\|BASE_URL\|PROXY\|rewrites\|3000\|3002\|8000\|8080" ...` | 排查前端 API 配置 | ✅ 确认默认 API 指向 8080 |
| 10 | `ss -ltnp \| rg ':3000\|:3002\|:8000\|:8080\|:9000'` | 查看监听端口 | ✅ 确认 3000、3002、8080 监听状态 |
| 11 | `docker ps --format ...` | 查看 Docker 服务 | ✅ 确认 `codescalpel-frontend` 与 `codescalpel-server` 容器 |
| 12 | `docker inspect codescalpel-frontend --format ...` | 查看 3000 前端容器环境变量 | ✅ 确认 `NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1` |
| 13 | `curl -sS -o /dev/null -w ... http://127.0.0.1:3000/codesets ...` | 对比 3000、3002、8080 响应 | ✅ 3000 与 3002 页面返回 200 |
| 14 | `npm run build` | 第一次构建检查 | ✅ 通过 |
| 15 | `pkill/pgrep/ss` | 停止旧 3002 并确认端口释放 | ✅ 端口释放 |
| 16 | `rm -rf .next && npm run dev -- -H 0.0.0.0 -p 3002` | 重启 3002 服务 | ✅ 启动成功 |
| 17 | `curl -sS -o /dev/null -w ... http://127.0.0.1:3002/ ...` | 验证首页与 `/codesets` 本机 HTTP 状态 | ✅ 均返回 200 |
| 18 | `curl -sS http://127.0.0.1:3002/ \| rg ...` | 初步检查首页渲染文案 | ✅ 发现入口卡片仍有旧标题，决定同步修正 |
| 19 | `rg -n "layout\\.projects\|home\\.module\\....\|projects\\.title" web/app/src` | 定位首页入口卡片与页面标题 key | ✅ 找到相关 key |
| 20 | `apply_patch` | 同步首页入口卡片、相关页面标题与 A 级任务文档 | ✅ 写入成功 |
| 21 | `npm run build` | 第二次构建检查 | ✅ 通过 |
| 22 | `rm -rf .next && npm run dev -- -H 0.0.0.0 -p 3002` | 以最终代码重启 3002 | ✅ 启动成功，`Ready in 1600ms` |
| 23 | `chromium --headless --no-sandbox --disable-gpu --dump-dom http://127.0.0.1:3002/ ...` | 页面级验证首页菜单与入口卡片 | ✅ 显示 `Code / Diagrams / Agents / Draw` |
| 24 | `curl -sS -I http://192.168.67.3:3002/ ...` | 验证虚拟机 IP 访问 | ✅ 首页与 `/codesets` 均返回 200 |
| 25 | `git diff --stat && git status --short --branch` | 检查改动范围 | ✅ 仅包含本任务代码与文档 |
| 26 | `git diff --check` | 检查空白错误 | ✅ 通过 |
| 27 | `ss -ltnp \| rg ':3002'` | 确认 3002 监听状态 | ✅ `0.0.0.0:3002` 正在监听 |
| 28 | `git add ...` | 暂存本任务代码与文档 | ✅ 成功 |
| 29 | `git commit -m "feat(ui): rename navigation labels" -m "task: 202605212222-menu-label-rename"` | 提交本任务 | ✅ 成功 |
| 30 | `git push origin feat/ui-upgrade` | 推送当前分支 | ✅ 成功 |
