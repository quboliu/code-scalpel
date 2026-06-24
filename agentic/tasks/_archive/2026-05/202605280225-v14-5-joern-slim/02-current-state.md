# 02 现状分析

## 文档信息

- Task ID: 202605280225-v14-5-joern-slim
- 需求标题: v1.4 #5 worker-joern 镜像瘦身
- 日期: 2026-05-28
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `deployments/docker/worker-joern/Dockerfile`
- 构建脚本: `deployments/docker/worker-joern/build.sh`
- Compose 服务: `deployments/docker-compose.yml`
- Joern IR 脚本: `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `deployments/docker/worker-joern/Dockerfile` | 构建 Go worker、安装 Java 21 JRE、Joern CLI、Rust/Cargo、Python | 是 |
| `deployments/docker/worker-joern/build.sh` | 用 buildx 构建 `code-scalpel-worker-joern:latest` | 否 |
| `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | Joern CPG 转 IR proto | 否 |
| `deployments/docker-compose.yml` | 定义四个 Joern runtime worker | 否 |
| `agentic/tasks/202605280225-v14-5-joern-slim/*` | 本任务分析、设计、验证、交付记录 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
Postgres queue job
  -> worker-rust/c/cpp/python-runtime
  -> Go worker
  -> pkg/analyzer/joern 选择 rust2cpg / c2cpg.sh / pysrc2cpg
  -> Joern 生成 CPG
  -> joern --script /opt/cpg-to-ir.sc 输出 IR proto
  -> worker 写入 Neo4j
```

### 2.2 关键调用说明

- Rust 使用 `/opt/joern/joern-cli/rust2cpg`，实际转到 `frontends/rust2cpg/bin/rust2cpg`。
- C 与 C++ 使用 `/opt/joern/joern-cli/c2cpg.sh`，实际转到 `frontends/c2cpg/bin/c2cpg`。
- Python 使用 `/opt/joern/joern-cli/pysrc2cpg`，实际转到 `frontends/pysrc2cpg/bin/pysrc2cpg`。
- `cpg-to-ir.sc` 只显式 import `io.shiftleft.semanticcpg.language._`，因此 `io.joern.semanticcpg-*` 与 `io.shiftleft.*` 相关 jar 必须保留。

## 3. 当前实现机制

### 3.1 功能行为

- Dockerfile 第二阶段基于 `eclipse-temurin:21-jre`。
- 通过 apt 安装 `bash ca-certificates curl git unzip rustc cargo python3 python3-pip`。
- Joern v4.0.548 通过 build context 中的 zip 缓存解压到 `/opt/joern`，缓存不存在时从 GitHub release 下载。
- 当前 Dockerfile 不删除任何 Joern frontend。

### 3.2 关键逻辑

- `build.sh` 固定查找 `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/downloads/joern-cli-v4.0.548.zip`。
- 当前工作树中 `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli/` 与 zip 缓存均不存在；该目录在 W1 `.gitignore` 中被忽略。
- 本机现有 `code-scalpel-worker-joern:latest` 可作为真实目录结构依据。

### 3.3 已有保护/约束

- Joern 版本通过 `ARG JOERN_VERSION=v4.0.548` pin 住。
- `JAVA_OPTS="-Xmx4096m"` 保持 Joern 运行内存。
- 四个 runtime worker 已通过环境变量限定语言。

## 4. 已知问题

- 本机 `docker images code-scalpel-worker-joern:latest` 显示 6.43GB，明显超过目标。
- Joern 真实目录中 frontend 大头在 `frontends/<name>/`，不只是根目录 launcher 和顶层 `lib/io.joern.*`。
- 真实 frontend 名称与 brief 示例有差异：实际存在 `kotlin2cpg`、`php2cpg`、`jssrc2cpg.sh`、`swiftsrc2cpg.sh`、`abap2cpg`，而不是全部使用 `*src2cpg` 命名。
- 如果在 Joern 解压后的下一条 `RUN` 删除文件，Docker 底层层仍包含已删除文件，`docker images` 体积未必下降。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Joern CLI 根目录 launcher。
- `frontends/` 下每语言独立发行包。
- 顶层 `lib/` 下 Joern console、semanticcpg 与共享库。

### 5.2 相关接口

- 无 API 改动。

### 5.3 相关配置

- `PATH="/opt/joern/joern-cli:/opt/joern/joern-cli/bin:${PATH}"` 需要保留。
- `CS_JOERN_ENGINE=true`、`CS_RUST_ENGINE=false` 需要保留。

### 5.4 相关表结构 / 存储结构

- 无 schema 改动。

## 6. 上下游影响

### 6.1 上游依赖

- 上游依赖 GitHub Joern release zip 或本地缓存 zip。
- 当前可从既有镜像提取 Joern CLI 重建忽略缓存，减少网络下载风险。

### 6.2 下游影响

- Rust、C、C++、Python worker 应保持行为一致。
- Java、TypeScript 不走 `worker-joern`，删除对应 Joern frontend 不影响目标链路。
- 若未来有人尝试用 `worker-joern` 跑 Java/JS/Go/Kotlin/Swift/C#/PHP/Ruby/Ghidra/ABAP，会因 frontend 不存在而失败，这是本任务接受的边界。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，镜像保留全量 Joern frontend。
- 主要缺口: 缺少同层 cleanup，且需覆盖实际 `frontends/` 目录。
- 后续设计重点: 在 Joern 安装 `RUN` 中解压后立即删除未用 root launcher、Windows batch launcher、未用 `frontends/<name>` 目录，以及顶层未用 frontend jar；保留 semanticcpg 与三类目标 frontend。
