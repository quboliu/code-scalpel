# 01 需求分析

## 文档信息

- Task ID: 202605280225-v14-5-joern-slim
- 需求标题: v1.4 #5 worker-joern 镜像瘦身
- 日期: 2026-05-28
- 负责人: Codex
- 关联需求/工单: v1.4 #5

## 1. 需求背景

### 1.1 业务背景

`worker-joern` 是 Rust、C、C++、Python 语义分析 worker 共用的运行时镜像。当前镜像包含 Joern v4 全量 frontend，拉取和部署成本偏高，影响 CI 与边缘部署效率。

### 1.2 触发原因

Code Scalpel 当前只通过 Joern 使用 `rust2cpg`、`c2cpg` 与 `pysrc2cpg`，但镜像仍保留 Java、JavaScript、Go、Kotlin、Swift、C#、PHP、Ruby、Ghidra 等未使用 frontend。

### 1.3 当前痛点

- `docker images code-scalpel-worker-joern:latest` 显示镜像约 6.43GB，用户给出的目标基线为 5.47GB。
- Joern 解压目录约 2.6GB，其中 `frontends/` 约 2.4GB，大量未使用 frontend 占用空间。
- 不必要的大镜像会拖慢构建、分发、部署和 worker recreate。

## 2. 目标与非目标

### 2.1 目标

- 修改 `deployments/docker/worker-joern/Dockerfile`，在 Joern 安装阶段删除未使用 frontend。
- 只保留 `rust2cpg`、`c2cpg.sh`、`pysrc2cpg` 及其运行需要的共享库。
- 保留 `io.shiftleft.semanticcpg.language._` 所需的 `semanticcpg` 共享能力，不能破坏 `cpg-to-ir.sc`。
- 让 `docker images code-scalpel-worker-joern:latest` 显示体积不超过 3GB。
- 重建并重启 Rust、C、C++、Python 四个 Joern worker，重跑四个 fixture job，确认边类型覆盖无明显回退。

### 2.2 非目标

- 不改 Java、TypeScript 或通用 Go worker 的业务逻辑。
- 不改 queue、Neo4j 写入、IR proto、`cpg-to-ir.sc` 映射逻辑。
- 不升级 Joern 版本。
- 不做 git commit。

## 3. 输入与输出

### 3.1 输入

- 用户输入: v1.4 #5 brief、Dockerfile、build 脚本、W1 Joern benchmark 资料与验证要求。
- 系统输入: 当前仓库 `deployments/docker-compose.yml` 中四个 Joern runtime worker 的服务定义。
- 依赖输入: 本机现有 `code-scalpel-worker-joern:latest` 镜像中 `/opt/joern/joern-cli` 的真实目录结构。

### 3.2 输出

- 页面/接口输出: 无。
- 数据输出: 新的 `code-scalpel-worker-joern:latest` 镜像。
- 日志/指标输出: build 输出、`docker images` 体积、四个 fixture job 完成状态与边类型统计。

## 4. 影响范围

### 4.1 涉及模块

- `deployments/docker/worker-joern/Dockerfile`
- `deployments/docker/worker-joern/build.sh`
- `worker-rust-runtime`、`worker-c-runtime`、`worker-cpp-runtime`、`worker-python-runtime`

### 4.2 涉及接口

- 不涉及对外 API 或内部公共接口变更。

### 4.3 涉及配置

- Dockerfile 内 Joern 安装层的文件清理策略。

### 4.4 涉及数据/存储

- 不变更数据库 schema。
- 验证阶段会重排分析 job，并按要求清理或覆盖对应验证数据。

### 4.5 涉及部署/运维

- 需要重新构建 `code-scalpel-worker-joern:latest`。
- 需要重启四个 Joern runtime worker。

## 5. 约束条件

- 技术约束: 清理后必须保留 `rust2cpg`、`c2cpg.sh`、`pysrc2cpg`、`joern`、`semanticcpg` 与 CPG 共享库。
- 时间约束: 当前任务内完成最小闭环验证。
- 兼容性约束: Rust、C、C++、Python 四类 worker 的分析输出不能出现明显边类型回退。
- 安全/权限约束: 遵守 Docker 资源纪律，不执行会误删用户数据的全量 volume prune。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 误删共享 jar 或共享 frontend 依赖 | `cpg-to-ir.sc` 或保留 frontend 启动失败 | 中 | 基于真实镜像目录核对保留项，构建后直接运行四语言 job 验证 |
| 在独立 Docker 层删除文件导致镜像体积不降 | 无法达到 `docker images` ≤ 3GB | 高 | 在 Joern 解压同一个 `RUN` 层执行 cleanup |
| W1 本地 Joern zip 缓存缺失 | build 可能 fallback 下载很慢 | 中 | 优先复用本机既有镜像重建本地缓存，必要时再走网络下载 |
| 删除 Java/JS 等 frontend 后有人误用 worker-joern 分析这些语言 | 对非目标语言不可用 | 低 | 本任务非目标语言已有专用 worker，Dockerfile 注释说明保留范围 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 镜像构建 | `bash deployments/docker/worker-joern/build.sh` 成功 |
| AC-2 | 镜像体积 | `docker images code-scalpel-worker-joern:latest` 显示 ≤ 3GB |
| AC-3 | worker 重启 | `worker-rust-runtime`、`worker-c-runtime`、`worker-cpp-runtime`、`worker-python-runtime` 使用新镜像 recreate 成功 |
| AC-4 | fixture 验证 | tokio、redis、leveldb、fastapi 四个 fixture job 完成 |
| AC-5 | 边类型回归 | edge_types 回退小于 10%，并满足 brief 中 tokio ≥10、redis ≥12、leveldb ≥12、fastapi ≥9 的门槛 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: W1 `joern-install/joern-cli` 目录在当前工作树缺失，需以现有 Docker 镜像内真实目录作为结构依据。
- 是否存在阻塞: 暂无；若 build 缓存缺失导致下载不可接受，将先重建本地忽略缓存再构建。
