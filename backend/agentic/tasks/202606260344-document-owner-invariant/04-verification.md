# 04 验证

## 单元与包测试

```bash
go test ./internal/models ./internal/bootstrap ./internal/bootstrap/assetcore ./pkg/api/doccollection
go test ./pkg/api/doccreation ./pkg/api/market ./pkg/api/space ./pkg/api/studio ./pkg/api/generation
go test ./...
```

结果：全部通过。

## 部署验证

执行：

```bash
docker compose -f deployments/docker-compose.yml --env-file deployments/.env up -d --build server
```

结果：`codescalpel-server` 重建并健康启动，端口 `0.0.0.0:8080->8080/tcp`。

## 数据库验证

迁移前：

```text
zero_owner = 10
invalid_visibility = 0
public_without_revision = 0
```

迁移后：

```text
zero_owner = 0
invalid_visibility = 0
public_without_revision = 0
assetcore_migrations includes 08-document-asset-invariants
```

Postgres 已安装约束：

```text
ck_documents_owner_id_nonzero
ck_documents_public_requires_revision
ck_documents_visibility_values
```

## API 验证

用 `http://192.168.67.3:8080/api/v1` 登录 demo 用户后，请求第一篇 seed 文档详情：

```text
collection_id = 39c15827-fbd7-4cc8-95be-cde0a6ca0efa
document_id = 7cb11a65-6893-460d-856e-f0823904e046
list_total = 10
HTTP_STATUS = 200
title = BERT 和 GPT 架构对比及与 Transformer 的关系
owner_id = 52e8df9f-35de-431b-abbc-2470a252e8b2
visibility = private
```

## 浏览器验证

用 Puppeteer 打开：

```text
http://192.168.67.3:3000/doc-collections/7cb11a65-6893-460d-856e-f0823904e046
```

结果：

```text
titlePresent = true
notFoundPresent = false
apiFailures = []
requestFailures = []
consoleErrors = []
```

页面显示文章标题和正文，不再显示「该文档可能已被删除，或你没有访问权限。」。

