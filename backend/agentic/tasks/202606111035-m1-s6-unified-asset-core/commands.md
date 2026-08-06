# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && pwd && rg --files ...` | 获取 task-id 时间、确认仓库与关键文件 | 成功 |
| 2 | `sed -n ... docs/adr/0019-unified-asset-core.md` / `sed -n ... pkg/api/access/policy.go` / `sed -n ... pkg/api/forkguard/forkguard.go` / `rg -n ...` | 读取 ADR、旧 access/forkguard 与裸谓词分布 | 成功 |
| 3 | `mkdir -p ... && cp ... commands.md` | 初始化任务目录并复制模板 | 失败：模板目录没有 `commands.md`，已改为手工创建 |
| 4 | `GOCACHE=/tmp/go-build-cache go test ./pkg/assets` | 验证新 `pkg/assets` 单测 | 首次失败：测试误用未锁定的 `gorm.io/driver/sqlite`；改为仓库既有 `github.com/glebarez/sqlite` 后通过 |
| 5 | `perl -pi ... pkg/api/(access/forkguard)` | 机械迁移旧 import 路径到 `pkg/assets` | 成功 |
| 6 | `gofmt -w pkg/assets ... && GOCACHE=/tmp/go-build-cache go build ./...` | 格式化并做中途编译验证 | 通过 |
| 7 | `GOCACHE=/tmp/go-build-cache go test ./...` | 首轮全量测试 | 失败：旧测试夹具缺统一资产字段；已补齐夹具，不改断言 |
| 8 | `GOCACHE=/tmp/go-build-cache go test ./pkg/api/doccollection ./pkg/api/doccreation ./pkg/api/drawchat ./pkg/api/market ./pkg/composerctx` | 失败包定向回归 | 通过 |
| 9 | `rg -n "visibility\\s*=\\s*'public'|visibility\\s+IN|visibility = \\?|owner_id = \\?|published_version_id IS NOT NULL|published_revision_id IS NOT NULL" ...` | 裸谓词残留清单 | 成功，残留已分类写入报告 |
| 10 | `rg -n "pkg/api/(access|forkguard)|package access|package forkguard|VisibleScope|VisibleClause|visibility IN" ...` | 旧包/旧 API 残留核对 | 成功，业务代码无旧 import/package/API；仅一条测试注释提及旧路径 |
| 11 | `GOCACHE=/tmp/go-build-cache go build ./...` | 最终构建验证 | 通过 |
| 12 | `GOCACHE=/tmp/go-build-cache go test ./...` | 最终全量测试验证 | 通过 |
