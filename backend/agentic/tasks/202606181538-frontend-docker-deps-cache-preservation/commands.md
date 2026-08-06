# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` / `git status --short --branch` | 生成任务号并确认工作区 | 成功，任务号 `202606181538`，工作区干净 |
| 2 | `apply_patch` | 创建 P 级前端依赖缓存稳定化任务文档 | 成功 |
| 3 | `docker compose --progress=plain -f deployments/docker-compose.yml build frontend` | 建立热缓存基线 | 成功，所有关键层均 `CACHED` |
| 4 | `apply_patch` | 添加临时源码探针文件 `web/app/src/__cache_probe__.txt` | 成功 |
| 5 | `docker compose --progress=plain -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 在源码变化但 package lock 不变时复现真实部署路径 | 成功，`npm ci` 命中 `CACHED`，只有源码复制和 Next build 重跑 |
| 6 | `apply_patch` | 删除临时源码探针文件 | 成功 |
| 7 | `docker compose --progress=plain -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 干净源码再次部署，观察依赖层稳定性 | 成功，`npm ci` 重跑约 15 秒，证明 builder layer cache 仍不稳定 |
| 8 | `sed -n ...deployments/docker-compose.yml` / `ls scripts` / `find deployments` | 查看现有 frontend compose 配置和脚本/override 约定 | 成功 |
| 9 | `apply_patch` | 新增 cached frontend Dockerfile、compose override、部署脚本，并补充现状与方案设计 | 成功 |
| 10 | `chmod +x scripts/deploy-frontend-cached.sh` / `scripts/deploy-frontend-cached.sh` | 首次运行 cached 部署路径 | 成功，创建 deps image；最终 frontend build 未执行 `npm ci`，发现 Dockerfile.cached ARG warning |
| 11 | `apply_patch` | 为 `Dockerfile.cached` 的 `FRONTEND_DEPS_IMAGE` 增加默认值，消除 BuildKit warning | 成功 |
| 12 | `scripts/deploy-frontend-cached.sh` | 重新验证无 warning cached 部署路径 | 成功，创建并复用 `code-scalpel-deps:e4e0e23df019434a`，最终 build 未执行 `npm ci` |
| 13 | `apply_patch` / `scripts/deploy-frontend-cached.sh` | 添加临时源码探针并用 cached 脚本验证源码变化场景 | 成功，复用 deps image，未执行 `npm ci` |
| 14 | `apply_patch` / `scripts/deploy-frontend-cached.sh` | 删除临时源码探针并部署回干净状态 | 成功，复用 deps image，未执行 `npm ci` |
| 15 | `docker compose -f deployments/docker-compose.yml ps frontend` / `curl -I ...graph?view=cards` / `docker image ls code-scalpel-deps` | 检查前端容器、HTTP 可达性和 deps image 状态 | 成功，前端 `Up`，HTTP 200，deps image 仅需保留当前 hash |
| 16 | `docker image rm code-scalpel-deps:cd579568de0778e4` | 清理实验阶段 deps image tag | 成功，仅保留 `code-scalpel-deps:e4e0e23df019434a` |
| 17 | `frontend-verify` | 真实浏览器验证 cached 部署后的 Cards 页面 | 成功，8 节点、6 边、console error 0 |
| 18 | `view_image /tmp/frontend-cache-deploy-cards.png` | 查看真实浏览器截图 | 成功 |
| 19 | `bash -n scripts/deploy-frontend-cached.sh` / `docker compose ... config --quiet` / `git status --short --branch` | 脚本语法、compose override 和工作区状态检查 | 成功 |
| 20 | `apply_patch` | 补充验证记录、交付总结和命令记录 | 成功 |
| 21 | `git diff --check` / `git diff --stat` / `git status --short --branch` | 提交前最终 diff 与工作区检查 | 成功，无 whitespace 问题；仅本任务新增文件未跟踪 |
| 22 | `git add ...` / `git commit -m ...` | 提交前端依赖缓存稳定化改动 | 成功，生成提交 `ff1010f4` |
