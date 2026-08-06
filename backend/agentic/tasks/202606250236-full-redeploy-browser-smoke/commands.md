# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 读取前端真实浏览器验证流程 | 成功 |
| 2 | `git status --short --branch` | 检查当前分支与工作区状态 | 成功，发现另一个未完成任务目录 |
| 3 | `rg --files -g 'docker-compose*.yml' -g 'compose*.yml' -g 'Dockerfile*'` | 查找部署与镜像构建入口 | 成功 |
| 4 | `git log --oneline -5` | 确认近期提交顺序 | 成功 |
| 5 | `sed -n '1,880p' deployments/docker-compose.yml` | 读取主 compose 文件 | 成功 |
| 6 | `find agentic/tasks -maxdepth 2 -path '*post-refactor-browser-smoke*' -type f -print` | 查找上一轮浏览器冒烟记录 | 成功 |
| 7 | `sed -n '1,220p' agentic/tasks/202606250209-post-refactor-browser-smoke/04-verification.md` | 复核上一轮验证的已知问题 | 成功 |
| 8 | `date +%Y%m%d%H%M` | 生成本任务 task-id 时间前缀 | 成功 |
| 9 | `apply_patch` | 创建本轮重部署验证任务文档 | 成功 |
| 10 | `sed -n '1,220p' deployments/docker/worker-joern/build.sh` | 复核 Joern worker 专用构建脚本 | 成功 |
| 11 | `docker compose -f deployments/docker-compose.yml ps` | 查看重部署前 compose 栈状态 | 成功，栈处于运行状态 |
| 12 | `docker compose -f deployments/docker-compose.yml down` | 停止并移除 compose 容器与网络，保留数据 | 成功 |
| 13 | `bash deployments/docker/worker-joern/build.sh` | 使用本地 Joern zip 缓存重建 Joern worker 镜像 | 成功 |
| 14 | `docker compose -f deployments/docker-compose.yml build server worker worker-java-runtime worker-ts-runtime decompiler hocuspocus frontend d2-renderer mermaid-renderer` | 构建应用镜像 | 成功，包含 Java worker |
| 15 | `docker compose -f deployments/docker-compose.yml up -d` | 启动完整开发栈 | 成功 |
| 16 | `docker compose -f deployments/docker-compose.yml ps` | 检查服务状态 | 成功，关键服务 Up/healthy |
| 17 | `curl -fsS http://localhost:8080/health` | 检查 API health | 成功 |
| 18 | `curl -fsS http://localhost:8080/ready` | 检查 API ready | 成功 |
| 19 | `curl -fsSI http://localhost:3000` | 检查前端入口 HTTP 状态 | 成功，HTTP 200 |
| 20 | `sed -n '1,260p' .agents/skills/frontend-verify/verify.cjs` | 复核浏览器验证 harness 行为 | 成功 |
| 21 | `frontend-verify withPage` | 真实 Chromium 访问 5 个核心页面并截图、量 DOM、收集 console error | 成功，console error 为 0 |
| 22 | `view_image /tmp/cs-redeploy-workbench-doc.png` | 人工抽查文档工作台截图 | 成功 |
| 23 | `view_image /tmp/cs-redeploy-workbench-draw.png` | 人工抽查绘图工作台截图 | 成功 |
| 24 | `view_image /tmp/cs-redeploy-doc-collections.png` | 人工抽查文档库截图 | 成功 |
| 25 | `view_image /tmp/cs-redeploy-diagram-sets.png` | 人工抽查图集列表截图 | 成功 |
| 26 | `docker compose -f deployments/docker-compose.yml logs --tail=160 ... \| rg -i 'panic\|fatal\|exception\|traceback\|\berror\b'` | 检查关键服务日志高风险关键字 | 无匹配，`rg` 返回 1 表示未发现匹配 |
| 27 | `docker image ls --format ... code-scalpel-* deployments-hocuspocus` | 查看镜像时间与大小 | 失败，`docker image ls` 最多接收一个 repository 参数 |
| 28 | `docker image ls --format ... \| rg '^(code-scalpel\|deployments-hocuspocus)'` | 查看本轮相关镜像状态 | 成功 |
| 29 | `git status --short --branch` | 检查工作区状态 | 成功，存在本任务目录与另一个未完成重构任务目录 |
| 30 | `apply_patch` | 更新本轮验证与交付文档 | 成功 |
| 31 | `git diff --check -- agentic/tasks/202606250236-full-redeploy-browser-smoke` | 提交前空白检查 | 成功 |
| 32 | `git diff --stat -- agentic/tasks/202606250236-full-redeploy-browser-smoke` | 查看未暂存 diff 统计 | 成功；新文件未暂存时无输出 |
| 33 | `git add agentic/tasks/202606250236-full-redeploy-browser-smoke` | 暂存本任务交付文档 | 成功 |
| 34 | `git diff --cached --check` | 暂存区空白检查 | 成功 |
| 35 | `git diff --cached --name-status` | 确认本次提交范围 | 成功，仅包含本任务目录 |
| 36 | `git status --short --branch` | 确认未暂存的其他任务目录未混入提交 | 成功 |
| 37 | `git add agentic/tasks/202606250236-full-redeploy-browser-smoke` | 重新暂存更新后的任务文档 | 成功 |
| 38 | `git diff --cached --check` | 重新检查暂存区空白 | 成功 |
| 39 | `git diff --cached --name-status` | 重新确认提交范围 | 成功，仅包含本任务目录 |
| 40 | `git commit -m "docs(agentic): 记录完整重部署浏览器验证" -m "task: 202606250236-full-redeploy-browser-smoke"` | 提交本轮验证记录 | 成功，提交 `9a5c3488` |
| 41 | `GIT_SSH_COMMAND="ssh -o ConnectTimeout=20" git push` | 推送本轮验证记录 | 成功，远端提示既有 Dependabot 漏洞告警 |
| 42 | `apply_patch` | 补齐 commit/push 命令记录 | 成功 |
