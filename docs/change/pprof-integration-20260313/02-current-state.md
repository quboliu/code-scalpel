# 现状分析：pprof 集成

## 当前状态
- 项目无任何性能分析集成
- `github.com/google/pprof` 不在 go.mod 中
- 无 profile 相关数据模型、API 或前端页面

## 可复用基础设施
- 文件上传：S3 presigned URL 机制已存在（用于源码上传），但 pprof 文件较小，可直接 multipart 上传
- Neo4j 图谱：Function/Method 节点已存在，可追加性能属性
- 前端框架：shadcn/ui + React Query 组件体系成熟
- 项目详情页已有 action cards，可新增 Profile 入口

## 关键匹配问题
pprof 中函数标识为 `包路径.函数名`（如 `main.handleRequest`），IR 节点 ID 为 `func:包路径.函数名` 或 `method:包路径.类型名.方法名`。需要做名称映射。

## 相关模块
- `internal/models/` — GORM 模型，需新增 profile 表
- `pkg/api/` — API handler 注册
- `cmd/server/` — 路由注册
- `web/app/src/lib/api.ts` — 前端 API 客户端
