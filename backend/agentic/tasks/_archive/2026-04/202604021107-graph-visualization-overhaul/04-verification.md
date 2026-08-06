# 部署与验证

## 文档信息

- Task ID: 202604021107-graph-visualization-overhaul
- 日期: 2026-04-02

## 构建/编译检查

### Go 后端
- `go build ./...` — 通过，无错误

### 前端
- TypeScript 编译检查未能执行：worktree 目录下未安装 node_modules
- 需在部署前执行 `cd web/app && pnpm install && pnpm build` 验证

## 变更验证清单

### 后端新增 API

| API | 验证方式 | 状态 |
|-----|---------|------|
| `GET /api/v1/projects/{id}/graph/packages` | Go 编译通过，路由注册位置正确 | 待集成测试 |
| `GET /api/v1/projects/{id}/graph/packages/:packageName/structure` | Go 编译通过，路由注册位置正确 | 待集成测试 |

### 前端改造

| 功能 | 验证方式 | 状态 |
|------|---------|------|
| L0 包视图（antv-dagre 布局） | 代码审查 | 待运行验证 |
| 双击包展开为 combo | 代码审查 | 待运行验证 |
| 焦点衰减交互 | 代码审查 | 待运行验证 |
| Minimap | 代码审查（G6 plugin 配置） | 待运行验证 |
| 面包屑导航 | 代码审查 | 待运行验证 |
| 优雅降级到旧 API | 代码审查 | 待运行验证 |

## 部署步骤

1. 在 worktree 目录或主仓库合并分支后：
   ```bash
   cd web/app && pnpm install && pnpm build
   ```
2. 后端重新编译部署
3. 确认 Neo4j 中有 Package 节点和 CONTAINS/DEFINES 关系
4. 访问 `/codesets/{id}/graph` 验证默认包视图
5. 双击包节点验证 combo 展开

## 未执行验证的原因

- 前端需要 node_modules 安装和 dev server 才能进行端到端验证
- 需要运行中的后端服务和 Neo4j 数据库进行 API 集成测试
