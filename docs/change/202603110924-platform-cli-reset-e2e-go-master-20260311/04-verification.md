# 202603110924-platform-cli-reset-e2e-go-master-20260311 验证说明

## 构建/编译检查

已执行：

- `PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go build -ldflags "...\" -o bin/code-scalpel ./cmd/cli`

结果：

- 平台 CLI 二进制成功构建
- 本次未修改业务代码，因此未额外执行 `go test ./...` 或前端构建作为主验证项

## 单元测试

- 本次任务未涉及代码修改，不适用

## 集成测试

已完成本地完整集成验证。

执行链路：

1. 彻底重置 docker compose 栈
2. 重新构建并启动所有服务
3. 使用平台 CLI 登录
4. 创建项目
5. 上传 `go-master.zip`
6. 触发并等待分析完成
7. 通过 CLI 检查 job、graph、file tree、file content
8. 额外验证重复分析时的 `source_unchanged` 保护

## 核心场景冒烟验证

### 环境重置

已执行：

- `docker compose -f deployments/docker-compose.yml down -v --remove-orphans`
- `docker compose -f deployments/docker-compose.yml up -d --build`

结果：

- 现有容器、网络、命名卷全部删除并重建
- PostgreSQL、Neo4j、MinIO、server、generation-worker、frontend 等核心服务重新启动成功

### 健康检查

已执行：

- `docker compose -f deployments/docker-compose.yml ps`
- `curl -s http://localhost:8080/health`

结果：

- `server` 返回 `{"service":"code-scalpel-api","status":"healthy"}`
- 核心服务状态均为 `Up`

### CLI 认证

已执行：

- `XDG_CONFIG_HOME=$PWD/.tmp/platform-cli-reset-e2e/config ./bin/code-scalpel auth login --email admin@codescalpel.local --password 'Admin123456!' --json`

结果：

- 登录成功
- 用户 ID：`4b3ef0d2-2743-4ee8-b904-3718fdb23643`

### 项目创建

已执行：

- `projects create --name 'go-master-cli-reset-e2e-20260311-1321' ... --json`

结果：

- 项目创建成功
- 项目 ID：`96eab938-68c1-464a-a415-389cb6777742`

### ZIP 上传

已执行：

- `projects upload 96eab938-68c1-464a-a415-389cb6777742 --file /home/quboliu/Downloads/go-master.zip --json`

结果：

- 上传成功
- object key：`projects/96eab938-68c1-464a-a415-389cb6777742/source.zip`

### 分析触发与等待

已执行：

- `projects analyze 96eab938-68c1-464a-a415-389cb6777742 --language go --wait --poll-interval 10s --json`

观察到的进度：

- `pending 0%`
- `processing 30%`
- `processing 84%`
- `processing 99%`
- `success 100%`

结果：

- job ID：`feb3cf1a-f2e5-4d5f-9341-e01d17be34dd`
- 状态：`success`
- attempts：`1`
- commit_hash / source fingerprint：`01fc85c1c2b7f426ad124a884c9e14ef:40749407`
- started_at：`2026-03-11T13:21:09Z`
- completed_at：`2026-03-11T13:22:59Z`

### Job 检查

已执行：

- `projects jobs 96eab938-68c1-464a-a415-389cb6777742 --json`
- `jobs get feb3cf1a-f2e5-4d5f-9341-e01d17be34dd --json`

结果：

- job 列表和 job 详情均正确返回成功任务

### 图谱检查

已执行：

- `projects graph 96eab938-68c1-464a-a415-389cb6777742 --output .tmp/platform-cli-reset-e2e/out/go-master-graph.json`

结果：

- 图谱导出成功
- 图谱摘要：
  - `total_nodes = 500`
  - `total_edges = 693`
  - `node_count = 500`
  - `edge_count = 693`

### 文件树检查

已执行：

- `projects files tree 96eab938-68c1-464a-a415-389cb6777742 --output .tmp/platform-cli-reset-e2e/out/go-master-tree.json`

结果：

- 文件树导出成功
- 文件树摘要：
  - `total_files = 15023`
  - `total_dirs = 1674`

### 文件内容检查

已执行：

- `projects files content 96eab938-68c1-464a-a415-389cb6777742 --path README.md --json`

结果：

- 文件内容读取成功
- `README.md`：
  - `encoding = utf-8`
  - `size = 1454`
  - `line_count = 43`
  - `truncated = false`
  - `is_binary = false`

### 边界行为检查

已执行：

- 再次执行 `projects analyze 96eab938-68c1-464a-a415-389cb6777742 --language go`

结果：

- 返回 `Error: api error (409): Source archive unchanged`
- 说明后端 unchanged-source 保护仍然生效
- CLI 仍未暴露 force / confirm 语义

## 部署步骤记录

1. 删除当前 compose 栈与卷：
   - `docker compose -f deployments/docker-compose.yml down -v --remove-orphans`
2. 冷启动重建：
   - `docker compose -f deployments/docker-compose.yml up -d --build`
3. 构建平台 CLI：
   - `PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go build ... -o bin/code-scalpel ./cmd/cli`
4. 使用独立 CLI 配置目录：
   - `.tmp/platform-cli-reset-e2e/config`

## 实际验证结果记录

### 成功项

- 已完成彻底环境重置
- 冷启动后服务恢复健康
- 平台 CLI 从登录到上传、分析、job 查询、graph、files 的主路径全部通过
- `go-master.zip` 在干净环境中分析成功

### 发现的缺口

- 对“源码未变化”的重复分析场景，CLI 仍然只能直接暴露后端 `409 Source archive unchanged`
- 当前 CLI 没有 force / confirm 重新分析路径

### 本次是否需要退回 API

- 不需要
- 本次主路径验证全部通过 CLI 完成

## 风险与替代验证

- 本次操作将删除本地卷，无法恢复旧数据
- 本次未使用 API 兜底
- 如后续要覆盖 knowledge generation / artifacts / templates 等 Web 新能力，当前 CLI 仍可能存在覆盖不足，需要单独评估
