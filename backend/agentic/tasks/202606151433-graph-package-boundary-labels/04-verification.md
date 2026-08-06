# 04 验证记录

## 构建与测试

### Go 聚焦测试

```bash
go test ./pkg/api/graph
```

结果：通过。

### 前端测试

```bash
make test-frontend
```

结果：通过。`26` 个测试文件、`154` 个测试通过。

### TypeScript 检查

```bash
cd web/app && npx tsc --noEmit
```

结果：通过。

### Docker 构建与部署

```bash
docker compose -f deployments/docker-compose.yml up -d --build server frontend
```

结果：成功。Compose 因依赖关系同时检查/重建了 `decompiler` 镜像；未执行 `down -v`，未删除数据卷。构建期间出现既有 npm engine/audit warning 和既有 Next lint warning，但 `next build` 编译、类型检查、静态页生成均成功。

部署后健康检查：

```bash
curl -fsS http://192.168.67.3:8080/health
curl -fsS -I http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

结果：后端返回 healthy，前端页面返回 `200 OK`。

### 全量 Go 测试

```bash
go test ./...
```

结果：失败，失败点在既有 `pkg/memory` 测试：

```text
TestStoreVectorSearchThenConfirmedPriority
SQL logic error: no such table: memories (1)
```

本任务相关的 `pkg/api/graph` 已通过；该失败不在本次变更写集内。

## 真实前端验证

使用 `.agents/skills/frontend-verify/verify.cjs` 对真实页面验证：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

### Layer 配置

Puppeteer 读取 MapLibre layer：

- `district-outline.line-width`: zoom `5` 时 `2.2`，zoom `10` 时 `6`
- `building-outline.line-width`: zoom `7` 时 `0.75`，zoom `12` 时 `1.8`
- `building-label.maxzoom`: `null`
- `building-label.iconAnchor`: `top`
- `building-label.textAnchor`: `top`

结论：包边界线宽稳定大于文件内部边界；文件 label 没有高 zoom 截断。

### 文件 label 持续显示

验证样本：`c.go`

- zoom `8.8`：渲染查询返回 `1`，包含 `c.go`
- zoom `12.5`：渲染查询返回 `1`，仍包含同一个 `c.go`
- `CONSOLE_ERRORS: 0`

结论：文件 label 出现后继续放大不会再消失。

### 文件 label 贴边

同一 `c.go` 样本：

- label 锚点到对应文件 geometry 边界的屏幕距离：`3.45px`
- 截图 `/tmp/graph-package-boundary-labels-verify.png` 显示 label 小色块贴在文件边界线上。

结论：label 已从内部漂浮点改为边界贴点。

### 截图

- `/tmp/graph-package-boundary-labels-verify.png`：高 zoom 下 `c.go` label 贴边且持续显示
- `/tmp/graph-package-boundary-labels-mid.png`：中等 zoom 下 package 外边界明显粗于内部文件分割线

## 结论

前三个需求已完成并部署到当前 live 栈。除既有 `pkg/memory` 全量测试失败外，本任务相关构建、测试与真实前端验证通过。
