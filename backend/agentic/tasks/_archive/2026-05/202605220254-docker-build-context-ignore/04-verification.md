# 部署与验证

## 构建/配置检查

- 执行 `docker compose -f deployments/docker-compose.yml config`，compose 配置可正常解析，输出 545 行。
- 执行最小 Docker build context 检查，确认 `.dockerignore` 可被 Docker 正常加载。

## 症状级验证

使用临时 Dockerfile 执行 `COPY . /context`，强制 Docker 传输过滤后的完整 build context。

验证结果：

- Docker build context 传输大小为 `138.53MB`，不再是用户报告中的 8GB 级别。
- 容器内校验 `/context/.claude` 不存在。
- 容器内校验 `/context/.antigravitycli` 不存在。
- 容器内校验不存在任何 `node_modules` 目录。
- 容器内校验不存在任何 `.next` 目录。

## 单元测试

本次为 `.dockerignore` 配置修复，没有新增可单测业务逻辑。

## 集成测试

未执行完整 `docker compose build worker`，原因是用户报告 BuildKit 缓存已经过大，完整构建在清理前可能继续产生额外缓存。改用最小 Dockerfile 的 context 传输验证来覆盖本次根因。

## 部署步骤记录

本阶段已完成构建上下文修复、BuildKit 缓存清理与 3000 前端更新：

1. 已 commit 并 push `.dockerignore` 修复。
2. 执行 `docker builder prune -a --filter until=24h -f` 清理 BuildKit 缓存。
3. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 重建前端镜像。
4. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 更新 3000 前端容器。

## 实际验证结果

- `.dockerignore` 规则生效：通过。
- Compose 配置解析：通过。
- 既有 BuildKit 缓存释放：通过，释放 `77.36GB`。
- 3000 部署更新：通过，`codescalpel-frontend` 已重建并启动。
- 3000 页面症状级验证：通过，`/` 与 `/codesets` 品牌区 left 坐标均为 `112px`，主页 AI 助手入口可打开浮窗。

## 空间变化

- 清理前：`/` 使用 `355G / 494G`，Docker Build Cache `223.1GB`。
- 清理后：`/` 使用 `279G / 494G`，Docker Build Cache `149.7GB`。
- 说明：清理后重建前端会重新生成少量缓存，因此最终 Build Cache 高于刚清理后的瞬时值。

## 高风险验证说明

- 风险评估：本次只改变 Docker build context，未改服务运行配置。
- 回滚方案：回滚 `.dockerignore` 本次新增规则。
- 灰度建议：本次已只更新 `frontend`，未重启 worker/server。
- 监控观察点：`docker system df` 中 Build Cache、构建日志 context 传输大小、容器健康状态。
