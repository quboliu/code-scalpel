# 修改说明

## 改了什么
集成 pprof 性能分析能力，支持上传 Go pprof 文件、解析热点函数、前端排行展示，以及在图视图中叠加热力着色。

## 为什么这么改
项目此前为纯静态分析，无法回答性能相关问题。pprof 是 Go 标准性能采样格式，集成成本低、价值高，实现"静态图 + 动态数据"的融合视图。

## 改动文件清单

### 后端
| 文件 | 变更 |
|------|------|
| `go.mod` / `go.sum` | 新增 `github.com/google/pprof` 依赖 |
| `internal/models/profile.go` | 新增 ProfileUpload 模型 |
| `pkg/api/profile/handler.go` | 新增 profile HTTP handler |
| `pkg/api/profile/service.go` | 新增 pprof 解析和查询服务 |
| `pkg/api/profile/dto.go` | 新增 DTO 定义 |
| `pkg/api/router.go` | 注册 profile 路由 |
| `cmd/server/main.go` | AutoMigrate 添加 ProfileUpload |

### 前端
| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | 新增 profile API 方法和类型定义 |
| `web/app/src/app/(dashboard)/projects/[id]/profile/page.tsx` | 新增 profile 页面 |
| `web/app/src/app/(dashboard)/projects/[id]/page.tsx` | 新增 Profile action card |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 热力模式按钮和节点热点详情 |

## 接口变更
- `POST /projects/:id/profile/upload` — 新增（multipart/form-data）
- `GET /projects/:id/profile/list` — 新增
- `GET /projects/:id/profile/:profileId/hotspots` — 新增

## 数据变更
- 新增 `profile_uploads` 表（GORM AutoMigrate 自动创建）

## 回滚预案
- 回退代码，`DROP TABLE profile_uploads;`

## 已知限制
- 热力着色依赖函数名精确匹配（pprof 函数名 vs 图节点 label）
- 未实现火焰图
- 暗色主题下热点面板颜色未适配
