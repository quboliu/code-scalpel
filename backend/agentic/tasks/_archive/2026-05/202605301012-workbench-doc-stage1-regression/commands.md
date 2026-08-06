# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `find scripts -maxdepth 1 -type f ... && rg -n "workbench/doc|doccreation|puppeteer|..." scripts web/app/src/__tests__ -S` | 搜索现有 smoke 脚本形态 | 成功 |
| 2 | `sed -n '1,160p' scripts/draw-v3-saveas-smoke.mjs && sed -n '1,140p' scripts/studio-browser-smoke.mjs` | 读取 Puppeteer smoke 写法和登录形态 | 成功 |
| 3 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202605301012` |
| 4 | `mkdir -p ... && cat > 01/02/03/commands.md` | 创建任务需求、现状、设计和命令记录 | 成功 |
| 5 | `cat > scripts/workbench-doc-smoke.mjs && node --check scripts/workbench-doc-smoke.mjs` | 新增 Workbench Doc 浏览器 smoke 脚本并做语法检查 | 成功 |
| 6 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml ps` | 检查独立验证栈状态 | 成功，server/frontend/postgres/minio 运行中 |
| 7 | `curl ...8280/health` / `curl ...3200/workbench/doc` | 检查独立验证栈服务可达性 | 成功，均为 200 |
| 8 | `DOC_CREATION_API_BASE=... scripts/doccreation-drafts-smoke.sh` | 首次运行 API smoke | 失败，`protect_creation_drafts_collection` 返回 204，暴露当前运行镜像是旧代码 |
| 9 | `sed -n '1,260p' deployments/docker-compose.drawv3-smoke.yml` | 读取独立栈 compose 配置，确认重建方式 | 成功 |
| 10 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` | 重建当前工作树 server/frontend 镜像 | 成功 |
| 11 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` | 重启当前镜像服务 | 成功 |
| 12 | `for i in $(seq 1 30); do curl ...; done` | 等待 server/frontend 健康 | 成功，首次检查即 200/200 |
| 13 | `DOC_CREATION_API_BASE=... scripts/doccreation-drafts-smoke.sh` | 重跑 API smoke | 成功，24/24 |
| 14 | `WORKBENCH_DOC_API_BASE=... node scripts/workbench-doc-smoke.mjs` | 首次运行浏览器 smoke | 成功，但 manual-first 因 demo 用户已有草稿被 skip |
| 15 | `rg -n \"Register|/register|...\" ... && sed -n ... pkg/api/auth/...` | 检查注册接口以创建干净 smoke 用户 | 成功 |
| 16 | `apply_patch` | 修改浏览器 smoke 为注册一次性干净用户并验证 manual-first 空状态 | 成功 |
| 17 | `node --check scripts/workbench-doc-smoke.mjs && WORKBENCH_DOC_API_BASE=... node scripts/workbench-doc-smoke.mjs` | 语法检查并重跑浏览器 smoke | 成功，manual-first、版本快照、版本对比均 PASS |
| 18 | `apply_patch` | 回填总矩阵中 manual-first 和版本查看/对比状态 | 成功 |
| 19 | `apply_patch` | 回填验证、交付和命令记录 | 成功 |
| 2026-05-30-1 | `/usr/local/go/bin/go test ./pkg/agent ./pkg/api/doccollection ./pkg/api/doccreation` | Stage 1 后端 targeted 总回归 | 通过 |
| 2026-05-30-2 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | Stage 1 前端类型检查 | 通过 |
| 2026-05-30-3 | `bash -n scripts/doccreation-drafts-smoke.sh && node --check scripts/workbench-doc-smoke.mjs` | smoke 脚本语法检查 | 通过 |
| 2026-05-30-4 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend` | 按当前代码重建独立 smoke 栈镜像 | 通过 |
| 2026-05-30-5 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend && ...health loop...` | 重启独立 smoke 栈并等待健康 | 通过，第 3 次 `api=200 web=200` |
| 2026-05-30-6 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh` | Stage 1 API smoke | 通过，`pass=24 fail=0 total=24` |
| 2026-05-30-7 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs` | Stage 1 浏览器 smoke | 通过 |
