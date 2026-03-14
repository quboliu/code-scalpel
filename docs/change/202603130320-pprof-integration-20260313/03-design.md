# 方案设计：pprof 性能热点集成

## 最终方案

### 架构
1. 用户通过前端上传 pprof 文件（multipart 直传 API，文件小无需 S3）
2. 后端解析 profile，提取函数→采样数映射
3. 存入 PostgreSQL profile_uploads 表（JSON 格式的热点数据）
4. 前端从 API 获取热点数据，渲染排行表和图上热力着色

### 变更点清单

#### 后端
| 文件 | 变更 |
|------|------|
| `go.mod` | 新增 `github.com/google/pprof` 依赖 |
| `internal/models/profile.go` | 新增 ProfileUpload 模型 |
| `pkg/api/profile/handler.go` | 新增 profile API handler |
| `pkg/api/profile/service.go` | 新增 profile 解析和查询服务 |
| `cmd/server/` 或路由注册文件 | 注册 profile 路由 |

#### 前端
| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | 新增 profile API 方法和类型 |
| `web/app/src/app/(dashboard)/projects/[id]/profile/page.tsx` | 新增 profile 页面 |
| `web/app/src/app/(dashboard)/projects/[id]/page.tsx` | 新增 Profile action card |
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 热力着色模式 |

### API 设计
- `POST /projects/:id/profile/upload` — 上传 pprof 文件（multipart/form-data）
- `GET /projects/:id/profile/list` — 获取项目的 profile 列表
- `GET /projects/:id/profile/:profileId/hotspots` — 获取热点函数排行

### 数据模型
```go
type ProfileUpload struct {
    ID        string    // UUID
    ProjectID string
    Name      string    // 用户提供或文件名
    Type      string    // cpu, heap, goroutine, etc.
    Samples   int       // 总采样数
    Hotspots  string    // JSON: [{function, flat, cum, flat_pct, cum_pct}]
    CreatedAt time.Time
}
```

### 热力着色方案
- 获取 profile hotspots 数据
- 按 function 名匹配 graph 中的 Function/Method 节点
- 匹配逻辑：pprof 函数名 `pkg.Func` → IR ID `func:pkg.Func` 或 `method:pkg.Type.Func`
- 前端：匹配到的节点按 CPU 采样比例设置背景透明度（红色渐变）

### 回滚方案
- 删除 profile 相关代码和数据库表
- `DROP TABLE profile_uploads;`

### 验证方案
- 使用 Go 标准工具生成测试 profile：`go test -cpuprofile=cpu.prof`
- 上传到系统验证解析结果
