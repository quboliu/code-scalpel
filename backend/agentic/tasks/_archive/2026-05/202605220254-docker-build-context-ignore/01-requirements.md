# 需求分析

## 需求背景

用户提供的磁盘与 Docker 证据显示，Docker 空间占用主要来自 BuildKit 构建缓存，而不是容器日志或 volume。根因集中在 code-scalpel 构建上下文过大：`deployments/docker-compose.yml` 中 `server`、`worker` 等服务使用项目根目录作为 build context，Dockerfile 中存在 `COPY . .`，而根 `.dockerignore` 未排除本地 agent 工作目录 `.claude/worktrees/` 与 `.antigravitycli/`，导致每次构建把大型本地目录带入上下文并形成 8GB 级缓存层。

## 目标与非目标

- 目标：修复根 `.dockerignore`，避免 `.claude/`、`.antigravitycli/`、嵌套 `node_modules` 与嵌套 `.next` 进入 Docker build context。
- 目标：降低后续 BuildKit 构建缓存继续膨胀的风险。
- 目标：保留当前 compose 与 Dockerfile 构建链路，不在本次重构构建上下文。
- 非目标：不自动执行 `docker builder prune -a` 这类破坏性清理。
- 非目标：不改变应用运行时环境变量、端口、镜像 tag 或服务拓扑。

## 输入输出

- 输入：用户提供的 Docker 空间分析、当前 `.dockerignore`、compose 和 Dockerfile。
- 输出：更新后的根 `.dockerignore` 与完整变更文档。

## 影响范围

- 影响 Docker build context 内容。
- 影响 `server`、`worker`、`cli` 等使用 `context: ..` 的服务构建。
- 不影响已经运行的容器，只有重新构建镜像时生效。

## 约束条件

- 修改前必须先完成分析与设计文档。
- 不能把未跟踪的 `.claude/worktrees/`、`.antigravitycli/` 混入提交。
- 清理 BuildKit 缓存需谨慎；本次默认只提供建议，不直接删除用户历史缓存。

## 风险点

- `.dockerignore` 规则过宽可能误排除构建所需文件。
- 规则过窄则不能阻止缓存继续膨胀。
- 变更涉及构建配置，属于 P 级部署相关风险，需要记录回滚与观察点。

## 验收标准

- 根 `.dockerignore` 明确排除 `.claude/`、`.antigravitycli/`、`**/node_modules`、`**/.next`。
- 通过命令验证这些目录不会再进入 Docker build context。
- `docker compose config` 能正常解析。
- 提供 BuildKit 缓存清理建议，但不擅自执行破坏性 prune。

## 高风险附加要求

- 风险评估：该改动只影响构建上下文，不影响运行时数据与数据库。
- 回滚方案：回滚 `.dockerignore` 对应规则即可。
- 灰度建议：先构建单个 `worker` 或 `server` 镜像验证，再完整重建部署。
- 监控观察点：`docker system df` 的 Build Cache、镜像构建耗时、构建上下文传输大小。
