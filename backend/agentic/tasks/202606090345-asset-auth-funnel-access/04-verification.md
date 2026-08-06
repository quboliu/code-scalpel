# 04 部署与验证

## 构建/单测

- `go build ./...`：全绿（1a/1b/1c 三轮各验一次）。
- `go vet`：受影响包全绿。
- `gofmt`：改动文件全 clean（diagramparadigm 目录另有 3 个**预先就未格式化**的无关文件，不属本次改动，未碰）。
- 单测：`pkg/api/access`（新增 TestVisibleClauseCol）、diagramparadigm / doccollection / doccreation / composerctx / agent 全绿。

## 部署

- `docker compose -p deployments up -d --build server`：server 镜像重建，healthy。
- 改动为 server 端读鉴权，worker 无需重建。

## Live 三态症状级验证（真实 deployed endpoint，非模拟）

栈：deployments，API http://localhost:8080/api/v1。账户：demo admin（admin@codescalpel.local）+ 现注册 user2（verify2@codescalpel.local）。
测试项目 P = zod (default sample, ba927a56…)，admin 私有。

### Slice 1a 单对象读守卫（/projects/:id/jobs[job.go:208] + /graph[graph.go:522]）

| 场景 | 期望 | 实际 |
| --- | --- | --- |
| owner 读自有私有 | 2xx | jobs=200 graph=200 ✓ |
| 非 owner 读他人私有 | 403 | jobs=403 graph=403 ✓ |
| 任意人读 public（P 设 public 后）| 2xx | jobs=200 graph=200 ✓ |
| 还原 private 后 非 owner 复读 | 403 | jobs=403 ✓ |

### Slice 1b 列表 scope（user2 GET /projects?include_public=true）

- P 设 public 期间：user2 可见数 = 1（仅 zod public），admin 其余 6 个私有项目**不可见** ✓。

### Slice 1c system 系范式列表 scope

- 否定向：user2 GET /diagram-paradigms → 不见 admin 的私有图范式（admin 见 1、user2 见 0）✓。
- 肯定向：user2 GET /doc-creation/paradigms → 见 system 写作范式"项目导读文档"（与 admin 返回同一条）✓，证明 `visibility IN (system)` 正确返回 system 行、未把 system 资源对普通用户弄没。

## 结论

谓词收口前后**语义完全等价**：读放行集合不变（owner ∪ 共享），无越权、无 system 资源误失。Slice 1 闭环。

## 清理

- 验证用 JWT token 文件（/tmp）已 shred 清理。
- 测试项目 P 已还原为 private。
- user2 为一次性测试账户（seed 可丢数据），保留无害。
