# 04 验证记录

## 文档信息

- Task ID: 202606010353-studio-assets-aggregation
- 需求标题: Studio 跨类型聚合端点 GET /studio/assets
- 日期: 2026-06-01
- 负责人: Codex

## 1. 构建验证

### 1.1 命令

```bash
GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go build ./...
```

### 1.2 结果

- 结果: 通过。
- 说明: 默认 `GOCACHE` 位于只读 home cache，已改用 `/tmp/codex-go-cache`。无编译错误。

## 2. 测试验证

### 2.1 相关包测试

```bash
GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/studio ./pkg/api/diagramset ./pkg/api/doccollection
```

结果:

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/studio
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/diagramset
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccollection
```

### 2.2 单测覆盖点

- 用户 A 拥有 1 个已发布图、1 个草稿图、1 个已发布文档、1 个草稿文档。
- 用户 B 拥有图与文档，用户 A 请求时不返回。
- builtin 图不进入 Studio 列表。
- 用户 A 的 archived 文档不进入 Studio 列表。
- `created_by=userA` 但 collection 属于用户 B 的文档不进入 Studio 列表，验证文档 owner 双条件。
- `type=diagram` 只返回图，`type=doc&status=published` 只返回已发布文档。
- `status=draft` 返回草稿图与草稿文档。
- `q=roadmap` 按标题命中文档。
- `page=2&page_size=2` 保持 `total=4`，返回第二页 2 条。
- invalid `type` 返回 HTTP 400。

## 3. 冒烟验证

- 通过 Gin test router 直接请求 `GET /api/v1/studio/assets`。
- 使用测试 auth middleware 注入 `middleware.ContextKeyUserID`，验证 handler 从 `middleware.GetUserID` 读取当前用户。
- 路由路径与 v1 group 注册形态一致。

## 4. 未执行项

- 未执行 Docker，符合本片约束。
- 未访问网络，符合本片约束。
- 未 commit，符合用户要求。
- 未做前端验证，本片范围为后端只读端点。

## 5. 验证结论

- 相关包测试通过。
- 全仓 build 通过。
- owner 过滤、状态过滤、搜索、分页和路由注册均有测试覆盖。
