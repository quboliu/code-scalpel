# 03 方案设计 — 修复 worker compose 共享 image tag 冲突

## 文档信息

- Task ID: 202605182225-seed-builtin-verify-and-fix
- 日期: 2026-05-18

## 问题症状

执行 `docker compose -f deployments/docker-compose.yml up --build -d` 时构建中断，错误信息：

```
target worker-java-runtime: failed to solve:
image "docker.io/library/code-scalpel-worker:latest": already exists
```

连带 `frontend builder` 构建被 CANCELED，最终只有 `server / worker / d2-renderer` 三个镜像产出，
`frontend` 与四个 worker 容器全部没起。

## 根因

`deployments/docker-compose.yml` 中有四个 service 全部声明了同一 build 指令 + 同一 image tag：

| service | build.dockerfile | image tag |
| --- | --- | --- |
| `worker` | `deployments/docker/Dockerfile.worker` | `code-scalpel-worker:latest` |
| `worker-java-runtime` | 同上 | 同上 |
| `worker-rust-runtime` | 同上 | 同上 |
| `generation-worker` | 同上 | 同上 |

BuildKit 默认并行构建多个 target；当多个 target 同时 export 到同一 image tag 时，
后到的会因为 reference 已被占用而报 `already exists`，从而引发整批构建 CANCEL。

旧的 docker 默认串行构建不会撞，所以历史 commit 没暴露问题。当前环境是新版 docker。

## 候选方案对比

### 方案 A：让 worker service 单独 build，其他三个只 image 引用

```yaml
worker:
  build:
    context: ..
    dockerfile: deployments/docker/Dockerfile.worker
  image: code-scalpel-worker:latest

worker-java-runtime:
  image: code-scalpel-worker:latest   # 只引用，不 build
  depends_on:
    worker:
      condition: service_started      # 由 worker 触发 build

worker-rust-runtime:
  image: code-scalpel-worker:latest
  depends_on:
    worker:
      condition: service_started

generation-worker:
  image: code-scalpel-worker:latest
  depends_on:
    worker:
      condition: service_started
```

- 优点：改动小（3 处删 build + 加 depends_on），构建只跑一次
- 缺点：worker 容器不存在时其他 3 个无法启动（实际无影响，本来就要 worker 先起）
- 风险：低

### 方案 B：四个 service 各分配不同 image tag

```yaml
worker:               image: code-scalpel-worker:go
worker-java-runtime:  image: code-scalpel-worker:java
worker-rust-runtime:  image: code-scalpel-worker:rust
generation-worker:    image: code-scalpel-worker:generation
```

- 优点：每个 service 完全独立，行为最直观
- 缺点：同一个 Dockerfile 产出 4 份相同镜像，磁盘 4× 浪费；其他依赖 image 名的脚本（如 smoke、k8s 部署）都得跟改
- 风险：中

### 方案 C：禁用 compose 并行构建（`COMPOSE_PARALLEL_LIMIT=1` 或 `--no-parallel`）

- 优点：零代码改动
- 缺点：要求用户每次启动都带环境变量或 flag；不解决根本问题；后续 CI/部署一旦忘记照样炸
- 风险：高（依赖人）

## 最终方案：A

**只让 `worker` service 触发 build；其他三个共享 image，靠 depends_on 触发先 build 后启**。

理由：
- 这是历史一直能跑通时的隐式行为（串行构建时第一个建完后面复用），只是把"隐式"变成"显式"
- 不引入新镜像 tag，下游脚本零影响
- 改动最小、回滚最简单（git revert 一次）

## 变更点清单

| 文件 | 改动 |
| --- | --- |
| `deployments/docker-compose.yml` | 删除 `worker-java-runtime / worker-rust-runtime / generation-worker` 三个 service 的 `build:` 段；为这三个 service 加 `depends_on: { worker: { condition: service_started } }` |

## 兼容性影响

- 现有依赖 `code-scalpel-worker:latest` 镜像名的所有脚本（k8s 部署、smoke compose 等）继续可用
- `docker compose pull` 行为不变（image tag 仍是 `code-scalpel-worker:latest`）
- 旧的命令 `docker compose build worker-java-runtime` 不再可用（改用 `docker compose build worker`）
- 多 service 间共享镜像本身就是 Docker Compose 标准用法，不属"奇技淫巧"

## 回滚方案

`git revert <commit>` 单次回滚即可。回滚后回到「并行构建撞 tag」的旧问题，
此时可用 `COMPOSE_PARALLEL_LIMIT=1 docker compose up --build -d` 作为临时绕过。

## 验证方案

1. 改完 compose 后清掉残留：`docker compose -f deployments/docker-compose.yml down --remove-orphans`
2. 重跑：`docker compose -f deployments/docker-compose.yml up --build -d`
3. 期待：构建一次性完成，14 个 service 全部 Started / Healthy
4. 进入 01-requirements.md 的 10 项验收清单
