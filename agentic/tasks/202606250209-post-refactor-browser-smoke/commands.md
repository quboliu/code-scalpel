# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认当前分支与工作区状态 | `main` 与 `origin/main` 对齐 |
| 2 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 生成 `202606250209` |
| 3 | `find . -maxdepth 3 \\( -name 'docker-compose*.yml' -o -name 'docker-compose*.yaml' -o -name 'compose*.yml' -o -name 'package.json' -o -name 'vite.config.*' -o -name 'next.config.*' \\) ...` | 定位部署与前端入口 | 确认主 compose 为 `deployments/docker-compose.yml`，前端位于 `web/app` |
| 4 | `docker ps --format ...` | 查看当前正在运行的开发栈 | `codescalpel-*` 全栈已运行，前端 `3000`、后端 `8080` 暴露 |
| 5 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 读取前端真实浏览器验证规范 | 确认使用 Puppeteer、真实 endpoint、截图和 Console error 门禁 |
| 6 | `rg -n "^(services:|volumes:|networks:|  [a-zA-Z0-9_-]+:|    build:|    image:|    container_name:|    ports:|    volumes:|      - )" deployments/docker-compose.yml` | 核对 compose 服务、端口和持久卷 | 确认存在 `deployments/.data/*` 持久目录，本轮不删除卷 |
| 7 | `find scripts deployments -maxdepth 2 -type f \\( -name '*.sh' -o -name '*.md' -o -name 'README*' \\) -print \| sort` | 查找部署脚本与说明 | 找到 `scripts/deploy-frontend-cached.sh`，但本轮需要全栈 compose |
| 8 | `rg -n "docker compose|compose up|deploy|redeploy|rebuild|codescalpel|3000|8080" README.md docs deployments scripts ...` | 查找官方启动和验证命令 | README 确认本地默认 compose 入口和 `localhost:3000` 入口 |
| 9 | `docker compose -f deployments/docker-compose.yml down` | 停止当前开发栈，准备重新部署 | 成功停止并移除容器/网络，未删除卷 |
| 10 | `docker compose -f deployments/docker-compose.yml up -d --build` | 尝试全栈重建并启动 | 失败：`worker-rust-runtime` 缺少 `joern_cache` build context，BuildKit 尝试拉取 `joern_cache:latest` 失败 |
| 11 | `rg -n "joern_cache|JOERN|worker-joern|cache" deployments scripts README.md docs ...` | 定位 Joern 镜像构建入口 | 找到 `deployments/docker/worker-joern/build.sh` |
| 12 | `sed -n '1,260p' deployments/docker/worker-joern/Dockerfile` | 核对 Joern Dockerfile build context 语义 | 确认 Dockerfile 依赖 `--mount=from=joern_cache` |
| 13 | `sed -n '1,220p' deployments/docker/worker-joern/build.sh` | 核对官方 Joern 镜像构建脚本 | 确认脚本会注入本地 Joern zip 缓存 |
| 14 | `docker image ls --format ... \| rg 'joern|code-scalpel-worker-joern|cache|worker'` | 查看本地 Worker 镜像状态 | 确认已有旧 Joern/Worker 镜像 |
| 15 | `bash deployments/docker/worker-joern/build.sh` | 使用本地 Joern 缓存重建 Joern Worker 镜像 | 成功生成 `code-scalpel-worker-joern:latest` |
| 16 | `docker compose -f deployments/docker-compose.yml build server worker worker-java-runtime worker-ts-runtime decompiler hocuspocus frontend d2-renderer mermaid-renderer` | 构建除 Joern 以外的主要业务镜像 | server、frontend、Go worker、TS worker、decompiler、hocuspocus、渲染器完成；Java worker 因 Maven Central 超时失败 |
| 17 | `docker compose -f deployments/docker-compose.yml build worker-java-runtime` | 单独重试 Java Worker 镜像构建 | 失败：Docker Hub metadata 请求超时 |
| 18 | `docker compose -f deployments/docker-compose.yml up -d` | 用已有/已构建镜像恢复全栈 | 成功启动全栈 |
| 19 | `docker compose -f deployments/docker-compose.yml ps` | 检查服务状态 | 所有服务 `Up`，关键依赖为 `healthy` |
| 20 | `curl -fsS http://localhost:8080/health` | 后端健康检查 | 返回 `healthy` |
| 21 | `curl -fsS http://localhost:8080/ready` | 后端依赖就绪检查 | 返回数据库与 Neo4j connected |
| 22 | `curl -fsSI http://localhost:3000` | 前端入口 HTTP 检查 | 返回 `HTTP/1.1 200 OK` |
| 23 | `sed -n '1,260p' .agents/skills/frontend-verify/verify.cjs` | 核对浏览器验证 harness 行为 | 确认支持截图、登录态注入、Console error 收集 |
| 24 | `node --version && test -x /usr/bin/chromium && /usr/bin/chromium --version` | 核对 Puppeteer 运行环境 | Node 22 与 Chromium 可用 |
| 25 | `test -d scripts/node_modules/puppeteer-core && echo puppeteer-core-present || echo puppeteer-core-missing` | 核对 Puppeteer 依赖 | `puppeteer-core` 存在 |
| 26 | `node .agents/skills/frontend-verify/verify.cjs shot /workbench/doc /tmp/cs-smoke-workbench-doc.png` | 真实浏览器截图文档工作台 | 成功，Console error 为 0 |
| 27 | `node .agents/skills/frontend-verify/verify.cjs shot /doc-collections /tmp/cs-smoke-doc-collections.png` | 真实浏览器截图文档库 | 成功，Console error 为 0 |
| 28 | `node .agents/skills/frontend-verify/verify.cjs shot /diagram-sets /tmp/cs-smoke-diagram-sets.png` | 真实浏览器截图图集库 | 成功，Console error 为 0 |
| 29 | `node .agents/skills/frontend-verify/verify.cjs shot /workbench/draw /tmp/cs-smoke-workbench-draw.png` | 真实浏览器截图绘图工作台 | 成功，Console error 为 0 |
| 30 | `node .agents/skills/frontend-verify/verify.cjs shot /workbench /tmp/cs-smoke-workbench.png` | 真实浏览器截图 Workbench 入口 | 成功，Console error 为 0 |
| 31 | `view_image` | 人工查看 4 张关键截图 | 确认页面均非空白/登录/错误页，渲染出实际业务内容 |
| 32 | `node - <<'NODE' ... DOM_SMOKE ... NODE` | DOM 尺寸与页面文本检查 | 4 个关键页面均有正常 `main` 尺寸和业务文本，Console error 为 0 |
| 33 | `docker compose -f deployments/docker-compose.yml logs --tail=120 server frontend hocuspocus 2>&1 \| rg -i "panic|fatal|exception|traceback|error"` | 检查核心服务近期错误日志 | 无匹配，`rg` 返回 1 表示未发现关键错误字样 |
| 34 | `docker image ls --format ... \| rg 'code-scalpel-(server|frontend|worker|worker-joern|worker-ts|worker-java-soot|decompiler|d2-renderer|mermaid-renderer)|deployments-hocuspocus'` | 核对本轮镜像新旧状态 | 除 Java worker 沿用 3 周前镜像外，其余关键镜像均为本轮新构建 |
| 35 | `git diff --check` | 检查文档改动是否有 whitespace 问题 | 通过 |
| 36 | `git status --short` | 检查待提交范围 | 仅本任务目录为新增文件 |
