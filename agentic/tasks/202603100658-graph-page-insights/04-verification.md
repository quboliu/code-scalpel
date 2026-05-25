# 04 部署与验证

## 文档信息

- Task ID: `202603100658-graph-page-insights`
- 需求标题: 图谱页面增加基于图库数据的预览分析洞察
- 日期: 2026-03-10
- 负责人: Codex

## 1. 构建 / 编译检查

- Go 编译验证：
  - `docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/graph ./pkg/graph/neo4j ./cmd/server`
  - 通过
- Frontend 生产构建：
  - `cd web/app && npm run build`
  - 通过

## 2. 单元测试

- 本次涉及包没有现成 `_test.go`
- 已通过 `go test` 完成编译级验证

## 3. 集成测试

- 重建并重启：
  - `docker compose -f deployments/docker-compose.yml up -d --build server frontend`
- 健康检查：
  - `http://localhost:8080/ready` 返回 `ready`
  - `http://localhost:3000/projects/48ebcc0e-5ed7-4346-8799-9ce38b210072/graph` 返回 `HTTP/1.1 200 OK`

## 4. 核心场景冒烟验证

### 4.1 图谱原接口未回归

- 请求：
  - `GET /api/v1/projects/48ebcc0e-5ed7-4346-8799-9ce38b210072/graph`
- 实际结果：
  - `total_nodes = 500`
  - `total_edges = 693`
- 说明：
  - 现有图谱浏览主链路仍正常

### 4.2 新洞察接口验证

- 请求：
  - `GET /api/v1/projects/48ebcc0e-5ed7-4346-8799-9ce38b210072/graph/insights`
- 实际返回包含：
  - `summary`
  - `hot_libraries`
  - `hot_packages`
  - `hot_files`
  - `hot_functions`

### 4.3 真实项目洞察结果验证

- `summary` 样例：
  - `packages = 715`
  - `functions = 31037`
  - `methods = 24778`
  - `calls = 2016088`
  - `references = 0`
- `hot_libraries` 前 3：
  - `cmd`
  - `runtime`
  - `crypto`
- `hot_packages` 前 3：
  - `cmd/cgo/internal/test`
  - `runtime`
  - `cmd/compile/internal/ssa`
- `hot_files` 前 3：
  - `/root/sdk/gotip/src/cmd/cgo/internal/test/callback.go`
  - `/root/sdk/gotip/src/cmd/compile/internal/syntax/parser.go`
  - `/root/sdk/gotip/src/net/http/h2_bundle.go`
- `hot_functions` 前 3：
  - `cmd/vendor/golang.org/x/tools/internal/refactor/inline.calleefx$4`
  - `cmd/go/internal/base.SetFromGOFLAGS`
  - `(Value).reset`

### 4.4 文件热点归一化验证

- 初版文件热点错误按 `file:line:column` 聚合
- 修复后改为按真实文件路径聚合
- 修复后 `hot_files` 返回结果已表现为源码文件路径，而不是单个符号位置

## 5. 部署步骤记录

1. 增加图谱洞察接口与 DTO
2. 增加 Neo4j 洞察聚合查询
3. 增加图谱页洞察面板
4. 执行 Go 编译验证
5. 执行前端 production build
6. 重建并重启 `server` 与 `frontend`
7. 对真实项目调用 `graph` 和 `graph/insights` 接口验证

## 6. 实际验证结果

- `AC-1` 通过
- `AC-2` 通过
- `AC-3` 通过
- `AC-4` 通过
