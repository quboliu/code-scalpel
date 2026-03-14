# 部署与验证

## 构建检查

- Go 编译 `go build ./...`：通过
- TypeScript 编译 `npx tsc --noEmit`：通过
- Docker server + frontend 镜像构建：成功

## 部署

- `docker compose up -d server frontend`：两个容器重新创建并启动成功

## API 验证

### 小文件（bounds.go）

请求：
```
GET /api/v1/projects/{id}/graph/file?path=/root/sdk/gotip/src/internal/abi/bounds.go
```

结果：
- 2 个文件内实体（BoundsDecode, BoundsEncode）
- 13 个外部一阶关系（panicBounds32, ssaGenValue 等）
- 13 条边（全部为 CALLS 关系）
- internal/external 标记正确

### 大文件（h2_bundle.go — 607 个实体）

请求：
```
GET /api/v1/projects/{id}/graph/file?path=/root/sdk/gotip/src/net/http/h2_bundle.go
```

结果：
- 607 个文件内实体
- 85 个外部一阶关系（truncated=true，受 maxExternal=50 限制）
- 1502 条关系边
- 截断标记正确

### 空文件测试

对不存在或无实体的文件路径返回空结果（nodes: null, internal_count: 0）。

## 前端验证

- 文件浏览器页面 HTTP 200
- TypeScript 编译无错误
- 代码/图谱切换按钮 UI 已渲染

## 功能验证

| 验证项 | 结果 |
|--------|------|
| Go 编译通过 | 通过 |
| TypeScript 编译通过 | 通过 |
| Docker 镜像构建成功 | 通过 |
| 文件图谱 API 返回正确数据 | 通过 |
| 文件内外实体标记正确 | 通过 |
| 外部节点截断逻辑正确 | 通过 |
| 前端页面可访问 | 通过 |
