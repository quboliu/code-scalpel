# 03 方案设计

## 文档信息

- Task ID: 202605280225-v14-5-joern-slim
- 需求标题: v1.4 #5 worker-joern 镜像瘦身
- 日期: 2026-05-28
- 负责人: Codex

## 1. 设计目标

- 将 `worker-joern` 镜像中未使用 Joern frontend 移除。
- 保留 Rust、C/C++、Python 三条生产链路所需文件。
- 保留 `cpg-to-ir.sc` 依赖的 semanticcpg 共享 API。
- 使 `docker images code-scalpel-worker-joern:latest` 显示体积 ≤ 3GB。
- 不扩大到 Joern 升级、worker 业务逻辑或 queue/graph 改动。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 Joern 解压后新增独立 `RUN rm ...` | 改动最小，接近 brief 示例 | Docker 旧层仍保留被删内容，镜像体积目标可能失败 | 否 |
| B | 在 Joern 解压同一个 `RUN` 中执行 cleanup | 真正减少最终镜像层大小，改动集中 | 需要改写现有安装 RUN，清理列表要覆盖真实目录 | 是 |
| C | 另加 Joern installer stage，只 COPY 清理后的目录到 runtime | 层语义清楚，可避免残留 | 改动比本需求更大，build cache 与 Dockerfile 复杂度上升 | 暂不采用 |
| D | 同时移除或替换 rustc/cargo | 可能进一步瘦身 | rust2cpg 依赖 Cargo/Rust 工具链，风险高 | 否 |

## 3. 最终方案

### 3.1 方案说明

在 `deployments/docker/worker-joern/Dockerfile` 的 Joern 安装 `RUN` 内，解压 Joern 后立即进入 `/opt/joern/joern-cli` 并执行 cleanup：

- 删除根目录未用 launcher 与 `.bat` 文件。
- 删除 `frontends/` 下未用 frontend 目录。
- 删除顶层 `lib/` 下未用 frontend 对应 jar。
- 显式保留:
  - root: `rust2cpg`、`c2cpg.sh`、`pysrc2cpg`、`joern`
  - frontend dirs: `frontends/rust2cpg`、`frontends/c2cpg`、`frontends/pysrc2cpg`
  - shared libs: `io.joern.semanticcpg-*`、`io.joern.x2cpg-*`、`io.shiftleft.*`、flatgraph、console、Scala 与运行时依赖

### 3.2 选择理由

- 同层清理是体积目标的必要条件。
- 真实 Joern v4 目录中大文件主要在 `frontends/<name>/lib`，删除整目录比只删 root launcher 更有效。
- `cpg-to-ir.sc` 的 import 范围集中在 semanticcpg 与 Java/Scala 标准库，不依赖被删 frontend。
- 保持 apt 工具链不变，降低 Rust frontend 运行风险。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `deployments/docker/worker-joern/Dockerfile` | 在 Joern 安装层加入 `cleanup_unused_joern_frontends` 逻辑 |
| 接口 | 无 | 不改 API |
| 配置 | 无外部配置变更 | Dockerfile 内部构建行为变化 |
| 部署 | 重建 `code-scalpel-worker-joern:latest` | 重新创建四个 Joern runtime worker |
| 文档 | `agentic/tasks/202605280225-v14-5-joern-slim/` | 补齐 01-05 与 commands |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: Rust、C、C++、Python worker 行为保持兼容；非目标 Joern frontend 不再存在。

### 5.2 数据结构变更

- 无。

### 5.3 配置变更

- 无运行时配置变更。

## 6. 兼容性影响

- 向后兼容: 对四个目标语言兼容。
- 前端兼容: 无影响。
- 数据兼容: 无 schema 或数据格式变更。
- 部署兼容: 镜像 tag 不变，compose 服务无需改动；旧镜像可通过重新构建 Dockerfile 前版本回滚。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 删除实际被保留 frontend 间接依赖的 jar | 目标语言 CPG 生成失败 | 不删除三类目标 frontend 目录内私有 lib；顶层 shared lib 保留 | worker 日志、fixture job 状态 |
| semanticcpg 依赖缺失 | IR 转换失败 | 不删除 `io.joern.semanticcpg-*` 与 `io.shiftleft.*` | `cpg-to-ir.sc` 输出、edge_types |
| 镜像仍大于 3GB | 验收失败 | 同层清理，必要时复查 Docker history 和目录大小 | `docker images` |
| 本地 Joern 缓存缺失导致下载慢 | 构建耗时过长或失败 | 使用现有镜像重建被 `.gitignore` 忽略的 zip 缓存 | build 输出 |

## 8. 回滚方案

### 8.1 回滚条件

- 任一目标语言 frontend 无法启动。
- 四个 fixture job 任一失败。
- 边类型回退达到或超过 10%。

### 8.2 回滚步骤

1. 恢复 `deployments/docker/worker-joern/Dockerfile` 中 Joern cleanup 变更。
2. 重新执行 `bash deployments/docker/worker-joern/build.sh`。
3. 在 `deployments/` 下 recreate 四个 Joern runtime worker。

### 8.3 回滚影响

- 镜像体积回到原状态。
- Rust、C、C++、Python worker 回到全量 Joern CLI 行为。

## 9. 验证方案

### 9.1 构建验证

- 执行 `bash deployments/docker/worker-joern/build.sh`。
- 执行 `docker images code-scalpel-worker-joern:latest`，确认显示 ≤ 3GB。
- 视需要执行容器内文件检查，确认被删 frontend 不存在、保留 frontend 存在。

### 9.2 测试验证

- 在 `deployments/` 下执行 `docker compose up -d --force-recreate worker-rust-runtime worker-c-runtime worker-cpp-runtime worker-python-runtime`。
- 重排 tokio、redis、leveldb、fastapi 四个 fixture job。
- 等待 job 完成，读取 Neo4j 或 IR 统计确认 edge_types。

### 9.3 冒烟验证

- 查看四个 worker 容器状态与日志。
- 确认 Joern 启动、CPG 生成、IR 转换、Neo4j 写入链路完整。

### 9.4 监控观察点

- `codescalpel_worker_jobs_processed_total`
- `codescalpel_worker_job_duration_seconds`
- worker 容器日志中的 Joern subprocess 错误
- Neo4j 写入结果中的 edge_types

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 只改 `worker-joern` Dockerfile 与任务文档，不改业务代码，不提交 git。
- 需补充事项: 验证阶段根据当前数据库与 fixture job 现状决定重排命令；所有命令记录到 `commands.md`。
