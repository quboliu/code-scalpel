# 202603110323-knowledge-generation-studio-lineage-phase1 验证说明

## 构建/编译检查

已执行：

- `PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/gofmt -w pkg/api/artifact/dto.go pkg/api/artifact/service.go pkg/api/artifact/handler.go`
- `PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...`
- `npm --prefix web/app run build`

结果：

- Go 测试通过
- 前端生产构建通过
- 新增后端 lineage API 与前端 Studio 页面均通过编译

## 单元测试

- 仓库当前相关模块无新增单元测试
- 以 `go test -buildvcs=false ./...` 作为本次后端回归检查

## 集成测试

已完成本地运行态 smoke。

执行过程：

1. 检查 compose 栈状态，发现此前 `postgres`、`neo4j`、`minio` 已退出，导致 `server` / `generation-worker` 因解析 `postgres` 失败持续重启。
2. 执行：
   - `docker compose -f deployments/docker-compose.yml up -d postgres neo4j minio minio-init server generation-worker frontend`
3. 基础设施恢复后，再执行：
   - `docker restart codescalpel-server codescalpel-generation-worker`
4. 服务恢复正常后，继续进行登录、API、页面 smoke。

## 核心场景冒烟验证

### 已验证

- Studio 页面新增 lineage 查询与渲染逻辑可通过 TypeScript/Next.js 构建
- 后端新增 `GET /artifacts/:id/lineage` 路由可通过 Go 编译
- `POST /api/v1/auth/login` 成功获取管理员 token
- `GET /api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/lineage` 成功返回完整链路
- lineage 返回包含：
  - root artifact `11887fe5-2e18-40ff-bda4-71947576d172`
  - selected artifact `e700de54-831d-4f98-ae77-275c4edec1fe`
  - `total = 2`
- `GET /api/v1/artifacts/:id/content` 对 root / child 两个 artifact 均返回 `inline_content`
- `GET /api/v1/artifacts/11887fe5-2e18-40ff-bda4-71947576d172/report` 返回 generation report
- `GET /api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/feedback` 返回 `{"feedback":[],"total":0}`
- `GET http://localhost:3000/projects/1a260ad5-d9cf-4da3-bd17-1e792009d7e2/studio` 返回 HTTP `200`

### 未验证

- 未执行真实浏览器中的手工点击操作
- 未执行自动化前端 E2E 点击验证

## 部署步骤记录

本次未执行正式发布部署，但已完成本地 compose 栈恢复与运行态验证。

运行态检查与恢复命令：

- `docker ps --format '{{.Names}}\t{{.Status}}'`
- `docker logs --tail 40 codescalpel-server`
- `docker logs --tail 40 codescalpel-generation-worker`
- `docker compose -f deployments/docker-compose.yml up -d postgres neo4j minio minio-init server generation-worker frontend`
- `docker restart codescalpel-server codescalpel-generation-worker`

运行态 smoke 命令：

- `curl -X POST http://localhost:8080/api/v1/auth/login ...`
- `curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/lineage`
- `curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/artifacts/11887fe5-2e18-40ff-bda4-71947576d172/content`
- `curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/content`
- `curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/artifacts/11887fe5-2e18-40ff-bda4-71947576d172/report`
- `curl -H "Authorization: Bearer <token>" http://localhost:8080/api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/feedback`
- `curl http://localhost:3000/projects/1a260ad5-d9cf-4da3-bd17-1e792009d7e2/studio`

## 实际验证结果记录

### 成功项

- Go 全量测试通过
- 前端生产构建通过
- 本地 compose 栈已恢复
- `server`、`generation-worker`、`postgres`、`neo4j`、`minio` 均恢复可用
- lineage API 已经完成 live smoke
- Studio 路由已完成 live route smoke
- artifact content / report / feedback 相关联动 API 已完成抽样 smoke

### 阻塞项

- 无阻塞项影响本期最小验收
- 仍缺少浏览器内人工点击或自动化 E2E 级别验证

## 风险与替代验证

- 风险：尚未通过浏览器实际点击确认 lineage 节点切换时的视觉交互细节
- 当前替代验证：已通过真实项目、真实 artifact、真实鉴权 token 完成 API 与页面级 smoke，证明数据链路已经贯通
