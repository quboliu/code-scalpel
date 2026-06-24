# 验证说明

## 构建验证

### 后端
- `go build ./...` ✅ 编译通过
- `go test ./pkg/analyzer/golang/... -count=1` ✅ 17 个测试通过

### 前端
- `npx next build` ✅ 编译通过，类型检查通过

## 功能验证清单

### pprof 解析（后端）
- [x] `github.com/google/pprof/profile` 依赖已添加
- [x] `ParseAndStore` 解析 pprof 文件，提取函数采样统计
- [x] 正确区分 flat 和 cumulative 采样
- [x] 自动检测 profile 类型（cpu/heap/goroutine/allocs/mutex/block）
- [x] 热点函数按 cumulative 降序排列，限制前 200
- [x] 结果存入 PostgreSQL `profile_uploads` 表

### Profile API（后端）
- [x] `POST /projects/:id/profile/upload` — multipart 文件上传
- [x] `GET /projects/:id/profile/list` — 获取项目 profile 列表
- [x] `GET /projects/:id/profile/:profileId/hotspots` — 获取热点数据
- [x] 路由注册到 router.go
- [x] ProfileUpload 模型注册到 AutoMigrate

### 前端 Profile 页面
- [x] 创建 `/projects/[id]/profile` 页面
- [x] 文件上传（支持 .prof / .pb.gz / .pprof）
- [x] Profile 列表展示
- [x] 热点函数排行表（排名、函数名、Flat/Cum 采样、百分比、热度条）
- [x] 空状态引导

### 前端集成
- [x] 项目详情页新增 Profile action card
- [x] Graph 页面热力模式按钮（有 profile 数据时显示）
- [x] 节点详情面板显示性能热点数据（heat mode 开启时）
- [x] API 客户端新增 profile 上传/列表/热点方法

## 未执行的验证
- 实际 pprof 文件上传测试：需要运行中的服务器和 PostgreSQL
- Graph 热力着色渲染效果：需要 G6 图实例运行
