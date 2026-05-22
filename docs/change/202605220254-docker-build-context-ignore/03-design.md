# 方案设计

## 候选方案对比

### 方案一：只执行 Docker 缓存清理

- 优点：立即释放磁盘空间。
- 缺点：不修根因，下次构建仍会继续制造大型缓存层。

### 方案二：更新根 `.dockerignore`

- 优点：改动小，直接阻止本地工作目录和嵌套构建产物进入 context。
- 缺点：不能自动释放已有 BuildKit 缓存，需要另行清理。

### 方案三：重构 compose build context 和 Dockerfile COPY 范围

- 优点：长期更精确。
- 缺点：涉及多个镜像构建路径，风险与验证成本更高，不适合当前先止血需求。

## 最终方案与选择理由

采用方案二：在根 `.dockerignore` 增加 `.claude/`、`.antigravitycli/`、`**/node_modules`、`**/.next`。该方案能直接修复用户指出的构建上下文泄漏，改动范围最小，风险可控。

## 变更点清单

- 根 `.dockerignore` 增加本地 agent 工作目录排除规则。
- 根 `.dockerignore` 增加嵌套前端依赖与 Next.js 构建产物排除规则。
- 记录验证与后续缓存清理建议。

## 接口、数据结构、配置变更

- 接口：无变更。
- 数据结构：无变更。
- 配置：根 `.dockerignore` 变更。

## 兼容性影响

- `.claude/` 与 `.antigravitycli/` 是本地工具目录，不应参与镜像构建。
- `**/node_modules` 与 `**/.next` 是可再生成构建产物或依赖目录，不应作为 Go server/worker 构建输入。
- 根 `web` 已被排除，新增嵌套规则主要覆盖 `.claude/worktrees` 等本地副本。

## 回滚方案

- 删除本次新增 `.dockerignore` 规则即可回滚。
- 如果构建失败，先确认失败文件是否被新增规则误排除，再按最小范围恢复对应规则。

## 验证方案

- 执行 `.dockerignore` 规则匹配验证，确认 `.claude/worktrees`、`.antigravitycli`、嵌套 `node_modules`、嵌套 `.next` 会被排除。
- 执行 `docker compose -f deployments/docker-compose.yml config` 验证 compose 配置可解析。
- 不默认执行完整 Docker build，避免在未清缓存前继续扩大 BuildKit 缓存。

## 高风险附加内容

- 风险评估：仅影响镜像构建输入，不改运行时服务、数据库和 volume。
- 回滚方案：见上文。
- 灰度/分批发布建议：先构建 `worker`，确认 context 与构建耗时下降后再构建 `server` 和 `frontend`。
- 监控观察点：`docker system df`、`docker builder du`、构建日志中的 context 传输大小、目标镜像是否正常启动。
