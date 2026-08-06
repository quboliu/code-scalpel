# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606120251` |
| 2 | `pwd` | 确认工作目录 | 成功，位于仓库根目录 |
| 3 | `rg --files pkg/api pkg/graph internal tests \| head -200` | 初步定位 API 与 graph 文件 | 成功 |
| 4 | `rg -n "layout\|Layout\|graph" pkg/api internal pkg/graph/neo4j \| head -240` | 搜索布局与 graph 相关实现 | 成功 |
| 5 | `rg -n "analysis_version\|AnalysisVersion\|version_key\|versionKey\|latest.*job\|success.*job\|successful" . --glob '*.go'` | 搜索分析版本键来源 | 成功 |
| 6 | `rg -n "Register\|Router\|projects/:id\|/projects" pkg internal cmd --glob '*.go' \| head -240` | 搜索路由装配位置 | 成功 |
| 7 | `sed -n '1,260p' pkg/api/graph/handler.go` | 阅读 graph handler | 成功 |
| 8 | `sed -n '1,380p' pkg/api/graph/service.go` | 阅读 graph service | 成功 |
| 9 | `sed -n '620,720p' pkg/api/router.go` | 阅读 router 装配 | 成功 |
| 10 | `sed -n '40,140p' pkg/graph/neo4j/layout.go` | 阅读 LayoutPrecomputer | 成功 |
| 11 | `rg -n "func \\(h \\*Handler\\) RegisterRoutes\|GET\\(.*layout\|graph/layout\|communities\|GraphResponse\|LayoutCommunitiesResponse\|ErrorResponse" pkg/api/graph -S` | 定位 layout route 与 DTO | 成功 |
| 12 | `rg -n "type Job\|JobStatus\|Status.*success\|ProjectID\|Version\|CommitHash\|Branch\|jobAnalysisVersion" internal/models pkg/worker pkg/api/job -S` | 定位 job 模型和 worker 版本键 | 成功 |
| 13 | `sed -n '430,540p' pkg/worker/worker.go` | 确认 worker 布局版本键 | 成功 |
| 14 | `sed -n '1,220p' pkg/api/graph/dto.go` | 阅读 graph DTO | 成功 |
| 15 | `sed -n '620,670p' pkg/api/graph/handler.go` | 阅读 graph 路由注册 | 成功 |
| 16 | `sed -n '1,110p' internal/models/job.go` | 阅读 job 模型字段 | 成功 |
| 17 | `rg -n "loadAccessibleProject\|buildProjectVersion\|latest.*successful\|CompletedAt" pkg/api/graph pkg/api/job pkg/api/generation pkg/api/artifact -S` | 确认版本键和鉴权复用点 | 成功 |
| 18 | `sed -n '1,180p' pkg/api/graph/*test.go` | 阅读 graph 测试风格 | 成功 |
| 19 | `sed -n '420,660p' pkg/api/graph/service.go` | 阅读 buildProjectVersion 与 loadAccessibleProject | 成功 |
| 20 | `rg -n "NewService\\(\|graph.NewService\|layoutPrecomputer\|NewLayoutPrecomputer\|DB\\(\\)" -S . --glob '*.go'` | 搜索 service 构造与 precomputer 装配 | 成功 |
| 21 | `rg -n "sqlite\|gorm.Open\|AutoMigrate\|generate_uuid\|test.*DB\|Setup" pkg/api/graph pkg/api/*/*test.go tests/testutil internal -S \| head -220` | 搜索测试 DB 模式 | 成功 |
| 22 | `sed -n '1,110p' internal/models/project.go` | 阅读 project owner 字段 | 成功 |
| 23 | `sed -n '160,210p' pkg/graph/neo4j/layout.go` | 阅读 advisory lock 细节 | 成功 |
| 24 | `sed -n '1080,1115p' pkg/api/router.go` | 阅读 DB 句柄获取模式 | 成功 |
| 25 | `sed -n '1,110p' pkg/api/router.go` | 阅读 router imports | 成功 |
| 26 | `sed -n '150,190p' pkg/api/job/service.go` | 对照 latest successful job 查询模式 | 成功 |
| 27 | `sed -n '1,90p' pkg/api/middleware/auth.go` | 确认测试 auth context key | 成功 |
| 28 | `sed -n '360,390p' pkg/api/graph/dto.go` | 确认 ErrorResponse 位置 | 成功 |
| 29 | `sed -n '1,80p' pkg/api/studio/handler_test.go` | 参考 handler 测试模式 | 成功 |
| 30 | `sed -n '114,150p' pkg/api/studio/handler_test.go` | 参考 SQLite 测试 DB 建表方式 | 成功 |
| 31 | `apply_patch` | 创建任务需求、现状、设计、命令记录 | 成功 |
| 32 | `rg -n "Layout\|layout\|GraphConfig" internal/config pkg/api/graph pkg/worker cmd/worker -S` | 确认 layout timeout 与配置现状 | 成功 |
| 33 | `sed -n '1,120p' internal/config/config.go` | 阅读配置结构 | 成功 |
| 34 | `sed -n '200,250p' pkg/worker/worker.go` | 对照 worker layout timeout 默认值 | 成功 |
| 35 | `sed -n '145,180p' internal/config/config.go` | 确认 GraphConfig 无 layout rebuild 专项配置 | 成功 |
| 36 | `apply_patch` | 修改 graph DTO/service/handler/router 并新增 layout rebuild 单测 | 成功 |
| 37 | `gofmt -w pkg/api/graph/dto.go pkg/api/graph/service.go pkg/api/graph/handler.go pkg/api/router.go pkg/api/graph/layout_rebuild_test.go` | 格式化 Go 文件 | 成功 |
| 38 | `sed -n '1,240p' pkg/api/graph/layout_rebuild_test.go` | 检查新增测试前半段 | 成功 |
| 39 | `sed -n '240,360p' pkg/api/graph/layout_rebuild_test.go` | 检查新增测试后半段 | 成功 |
| 40 | `GOCACHE=/tmp/m7-rebuild-gocache go test ./pkg/api/graph` | 快速验证 graph 包新增测试 | 成功，`ok .../pkg/api/graph 0.016s` |
| 41 | `GOCACHE=/tmp/m7-rebuild-gocache go build ./...` | 全量构建验证 | 成功 |
| 42 | `GOCACHE=/tmp/m7-rebuild-gocache go test ./...` | 全量测试验证 | 成功 |
| 43 | `apply_patch` | 补齐验证、交付文档和 `/tmp/m7-rebuild-report.md` | 成功 |
| 44 | `rg -n "RebuildProjectLayout\|LayoutRebuild\|WithLayoutPrecomputer\|layout/rebuild\|NewLayoutPrecomputer" pkg/api/graph pkg/api/router.go` | 轻量检查新增符号和路由位置 | 成功 |
| 45 | `sed -n '1,120p' /tmp/m7-rebuild-report.md` | 检查外部报告内容 | 成功 |
| 46 | `apply_patch` | 补充最终检查命令记录 | 成功 |
