# 部署与验证

## 构建检查

- Go 编译 `go build ./...`：通过
- TypeScript 编译 `npx tsc --noEmit`：通过
- Docker server + frontend 镜像构建：成功

## 部署

- `docker compose up -d server frontend`：两个容器重新创建并启动成功

## API 验证

修复前（800 节点）：
```
Node types: Function: 800
Edge types: CALLS: 数百
```

修复后（800 节点）：
```
Node types: Function: 240, Method: 200, Struct: 160, Package: 120, Interface: 80
Edge types: CALLS: 543, CONTAINS: 480, DEFINES: 200
Total: 800 nodes, 1223 edges
```

## 功能验证

| 验证项 | 结果 |
|--------|------|
| API 返回 5 种节点类型 | Package(120) + Interface(80) + Struct(160) + Method(200) + Function(240) |
| API 返回 3 种边类型 | CALLS(543) + CONTAINS(480) + DEFINES(200) |
| 图谱页面 HTTP 200 | 通过 |
| 编译无错误 | Go + TypeScript 均通过 |
| Docker 镜像构建成功 | server + frontend 均成功 |
