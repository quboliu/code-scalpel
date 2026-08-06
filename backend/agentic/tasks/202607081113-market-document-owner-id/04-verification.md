# 04 验证：Market Document owner_id

## 失败测试证据

先增加 `owner_id != created_by` 的公开文档 fixture，并运行：

```bash
go test ./pkg/api/market -run TestMarketOnlyPublicAssets -count=1
```

结果失败，错误摘要：

```text
doc owner_id = "<created_by>", want document owner_id <owner_id>
```

这证明旧实现确实把 Document Market asset 的 `owner_id` 输出成 `created_by`。

## 修复后测试

```bash
gofmt -w pkg/api/market/service.go pkg/api/market/service_test.go
go test ./pkg/api/market -count=1
```

结果：

```text
ok github.com/quboliu/code-scalpel/backend/pkg/api/market 0.015s
```

## 部署验证

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

server 重建并启动。初次访问时 server 仍在 `health: starting`，`/health` 出现 connection reset，`/api/v1/auth/login` 经 :8000 返回 502；等待健康检查转绿后复验通过。

健康检查：

```text
{"service":"code-scalpel-api","status":"healthy"}
```

真实 endpoint：

```bash
GET http://192.168.67.3:8000/api/v1/market/assets?type=doc
```

结果：`status=200`，`total=1`，返回现有公开文档。

## 症状级验证限制

正式库当前没有 `visibility='public' AND published_revision_id IS NOT NULL AND owner_id <> created_by` 的文档：

```text
divergent_public_docs = 0
```

因此正式 endpoint 只能验证 Market doc list 正常返回；具体 owner/creator 错配症状由新增 HTTP 级回归测试覆盖。未手工改生产数据造样本。
