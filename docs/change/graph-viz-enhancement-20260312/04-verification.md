# 部署与验证

## 构建检查

- Go 编译 `go build ./...`：通过，无错误
- TypeScript 编译 `npx tsc --noEmit`：通过，无错误
- Docker server 镜像构建：成功
- Docker frontend 镜像构建：成功

## 部署

- `docker compose up -d server frontend`：两个容器重新创建并启动成功

## 验证结果

| 验证项 | 结果 |
|--------|------|
| Graph API 返回具体类型（Function 而非 Entity） | 通过 |
| 图谱页面 HTTP 200 | 通过 |
| Go 编译无错误 | 通过 |
| TypeScript 编译无错误 | 通过 |
| Docker 镜像构建成功 | 通过 |

## API 验证

修复前：
```json
{"type": "Entity", "name": "BoundsDecode"}
```

修复后：
```json
{"type": "Function", "name": "BoundsDecode"}
```

## 功能验证说明

### 节点类型颜色

- 不同类型节点显示对应 NODE_TYPE_STYLES 中定义的颜色和形状
- Function = 绿色圆形，Method = 浅绿色圆形，Package = 紫色菱形，Struct = 青色矩形等

### 节点选中高亮

- 点击节点后，该节点显示黄色边框 + 光晕效果（`stroke: #f59e0b`, `shadowBlur: 16`）
- 点击新节点时清除上一个节点的高亮
- 点击画布空白处清除所有高亮

### 搜索高亮

- 搜索结果点击后，节点定位到视口中心并同时应用选中高亮

### 节点详情

- 类型字段正确显示具体类型（Function、Method 等）而非通用 "Entity"
