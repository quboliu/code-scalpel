# Docker 资源约束

本机磁盘是稀缺资源。Docker BuildKit 默认无 GC 策略，build cache 反复留 `[builder N/M] COPY . .` 旧层永不自删，单层可达 8 GB。仓库历史上曾因此被 Docker 占满 570 GB（94% 是 build cache + dangling image），见 `agentic/tasks/202605250030-disk-usage-analysis-and-control/05-delivery.md`。所有 agent 在执行 Docker 相关动作时必须遵守以下纪律：

## 每次 `docker compose --build` 之后必须

- 如果是常规迭代（小幅 source 变化）：什么都不做，让 daemon.json 的 builder GC 自动回收（已配 20 GB 上限）
- 如果一次性跑了多次 build（比如调 bug 时连续 5 次 rebuild 同一服务）：立即 `docker image prune -f` 把变成 `<none>:<none>` 的老 tag 清掉
- 如果 build 失败 / 异常终止：`docker builder prune -f --filter 'until=1h'` 清最近的失败缓存

## 手动停容器 / 不再使用某个 stack 后必须

- `docker compose down` 而非只 `docker stop`（前者会同时清网络和 stopped 容器）
- 临时跑的容器（`docker run` 非 compose 启）：**必须**用 `--rm` 标记，停后自动删，避免堆积
- 长期不再用的服务：`docker compose down --rmi local --volumes` 一次性清干净
- 留下任何 `Exited (非 0)` 容器是 anti-pattern —— 它会引用 image 阻止 prune

## 拉了试错镜像后必须

- 实验完成确认不再用：立即 `docker rmi <image>:<tag>`
- 同一镜像不同 tag（如 timescaledb 6 个版本）：只留正在用的，其余 rmi
- 不要"留着以后说不定还用"—— 历史 6 个月数据：本仓库 zero 复用率，全部是死库存

## worktree 内绝不落 root 卷（规避方案）

**症状**：在某个 worktree 里跑过隔离/验证栈后，`git worktree remove` 报 `Permission denied`，目录删不掉。

**根因**：容器以 root 跑 + compose 用了**仓库相对路径的 bind mount**（如 `./.data-cody/postgres`、`./deployments/.data`），于是 root 写出的文件落进 worktree 目录，非 root 的当前用户删不动。真实事故：删 `fix/doc-generation-chatty-output` worktree 时 `deployments/.data/server-memories` 是 root 所有，只能 `sudo rm -rf` 收尾。

**规避（推荐 → 兜底）**：

1. **数据别落 worktree**（最干净）——
   - bind mount 从 `./.data*` 改成 docker **named volume**（落 `/var/lib/docker`，删 worktree 完全不受影响，清理走 `docker volume rm`）；
   - 或 bind 到 **worktree 外绝对路径**（`/tmp/cs-stack-<name>`、`~/.cache/cs-stacks/<name>`），worktree 只放代码；
   - 一次性验证栈**优先 `scripts/test-stack.sh`**（tmpfs，数据在内存、零落盘、零 root 文件）。
2. **容器以宿主 UID 跑**（治「root 写」）—— compose 服务加 `user: "${UID}:${GID}"`，写出的文件归你所有。注意 postgres/minio 等需要 root 初始化或固定 uid 的镜像不一定吃这招，适合 app 容器，DB 类配合方案 1。
3. **流程纪律** —— 删 worktree 前先 `docker compose -p <proj> -f <verify.yml> down -v` 停栈并删卷，再 `git worktree remove`。
4. **兜底** —— 真留了 root 残留：`sudo rm -rf <worktree-dir>`。不作为常规手段。

**遗留**：现有 `docker-compose.cody-verify.yml` / `studio-verify.yml` / `doctmpl-verify.yml` 等仍是 `./.data-*` 相对 bind，是这类事故的直接来源，待改造成 named volume（与 §测试体系「隔离栈用完即焚」一脉相承）。

## 定期巡检（每周或感觉变慢时）

```bash
docker system df                 # 看总览
docker buildx du | tail -3       # 看 build cache 是否被 GC 控制住
docker images | grep '<none>'    # 看 dangling，应该 < 5 个
df -h /                          # 系统盘剩余
```

如果 `docker system df` 总占用突破 100 GB，立即跑：

```bash
docker container prune -f
docker image prune -f
docker builder prune -af --filter 'until=24h'
```

## Daemon 配置已就位

`/etc/docker/daemon.json` 已配：

- `builder.gc.defaultKeepStorage: 20GB` — BuildKit cache 自动 GC 上限
- `log-opts.max-size: 10m` + `max-file: 3` — 单容器日志最多 30 MB

如果换机器 / 重装 Docker，先把这个文件复制过来（模板在 `agentic/tasks/202605250030-disk-usage-analysis-and-control/`）再启动 stack。

## 禁止事项

- 不要 `docker system prune --volumes` 除非显式确认 named volume 全是 dangling（误删用户数据）
- 不要在 daemon.json 关闭 builder.gc —— 历史已经证明无 GC 必然涨满磁盘
- 不要为了"build 快一点"绕过 GC 上限（cache 命中率换磁盘空间永远不值）
