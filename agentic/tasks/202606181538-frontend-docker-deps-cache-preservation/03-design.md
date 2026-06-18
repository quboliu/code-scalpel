# 方案设计

## 候选方案

### 方案一：提高 Docker daemon builder GC 上限

做法：修改 `/etc/docker/daemon.json` 的 `defaultKeepStorage`。

优点：

- 简单。
- 不改仓库代码。

缺点：

- 本机磁盘稀缺，历史上 BuildKit cache 曾膨胀到数百 GB。
- 只能缓解，不能保证依赖层不被回收。
- 不适合写进项目标准部署路径。

### 方案二：继续依赖当前 Dockerfile layer cache

做法：不改任何配置，接受偶发 `npm ci` 重跑。

优点：

- 零风险。

缺点：

- 已经实测不稳定。
- 高频前端迭代时等待时间不可控。

### 方案三：按 lockfile hash 固化依赖镜像

做法：

- 保留默认 `docker-compose.yml` 不变。
- 新增 `Dockerfile.cached`，最终构建从外部 `FRONTEND_DEPS_IMAGE` 复制 `node_modules`。
- 新增 `docker-compose.frontend-cache.yml` 覆盖 frontend dockerfile 与 build arg。
- 新增 `scripts/deploy-frontend-cached.sh`：
  - 根据 `package.json`、`package-lock.json`、`Dockerfile`、`Dockerfile.cached` 计算 hash。
  - 若 `code-scalpel-deps:<hash>` 不存在，先用原 Dockerfile 的 `deps` target 构建依赖镜像。
  - 用 override compose 构建和部署 frontend。

优点：

- 依赖层从 builder cache 转为命名 image，不受 builder GC 直接回收。
- `package*.json` 不变时，不再执行 `npm ci`。
- 默认 compose 兼容路径不变，系统启动不受影响。
- lockfile 变化会自动生成新 deps image，避免旧依赖误用。

缺点：

- 增加一个部署脚本和一个 deps 镜像。
- lockfile 频繁变化时会产生多个 deps image，需要后续按需清理旧 tag。

## 最终方案

采用方案三。原因：它把“依赖安装是否重跑”从可回收的 builder layer cache 中解耦出来，直接用 lockfile hash 控制依赖镜像生命周期，最符合本地高频前端迭代场景。

## 风险评估

- 依赖镜像 stale 风险：通过 hash 包含 `package.json` / `package-lock.json` / Dockerfile 避免。
- 磁盘风险：每个 deps image 较大，但只在 lockfile 或 Dockerfile 变化时新增，比反复保留大量 builder cache 更可控。
- 部署风险：默认 compose 不变；新路径只在使用脚本时生效，可随时回退。

## 回滚方案

- 停止使用 `scripts/deploy-frontend-cached.sh`。
- 回到原命令：`docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`。
- 如需清理依赖镜像，只删除 `code-scalpel-deps:*` 镜像，不动业务数据卷。

## 灰度/分批发布建议

- 先在本机 3000 使用脚本部署并验证。
- 保留默认 compose 路径一段时间作为回退。
- 后续若稳定，再把 agent 常用部署命令统一切到脚本。

## 监控观察点

- cached 部署日志中是否出现 `npm ci`。
- `docker image ls code-scalpel-deps` 的镜像数量与大小。
- `docker builder du` 的增长情况。
- 3000 前端 HTTP 与 Cards 页面 console error。

## 验证方案

- 首次运行 cached 脚本：允许构建 deps image。
- 再次在源码变化但 `package*.json` 不变时运行 cached 脚本：确认最终 frontend build 不执行 `npm ci`。
- 确认 3000 前端可访问。
