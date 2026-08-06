# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "documents|Document|doccollection" ...` | 定位 document API 与服务实现 | 成功 |
| 2 | `sed -n ... pkg/api/doccollection/...` | 阅读现有 DTO、handler、service | 成功 |
| 3 | `go test ./pkg/api/doccollection` | 验证 doccollection 包 | 通过 |
| 4 | `go test ./pkg/api ./pkg/api/doccollection` | 验证 router 与 doccollection 包 | 通过 |
| 5 | `git worktree add --detach ../cs-backend-doc-preview-build HEAD` | 创建 clean 构建上下文，避免部署其他未提交后端改动 | 成功 |
| 6 | `docker compose -f deployments/docker-compose.yml build server` | 从 clean worktree 构建 server 镜像 | 成功 |
| 7 | `docker compose up -d --no-build --force-recreate server` | 用原 compose 栈重建 server 容器 | 成功，容器 healthy |
| 8 | `node - <<'NODE' ...` | 登录并请求 preview 真实 API 冒烟 | 通过，返回 LLM 摘要与图片数组 |
| 9 | `chromium --headless ...` + CDP 脚本 | 验证 v1 页面 Preview 展开/收起 | 通过 |
