# 命令与工具记录

## 文档信息

- Task ID: 202605190346-i18n-and-fault-injection-test
- 日期: 2026-05-19

## 命令记录

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `grep -RnE "useI18n\|t\(['\"']layout\."` | 找项目 i18n 模式 | ✅ 用 `useI18n` + `t()` |
| 2 | `head -30 web/app/src/lib/i18n.tsx` | 字典格式 | ✅ flat key 风格 `'a.b': '...'` |
| 3 | `grep "interpolate"` | 变量插值语法 | ✅ `{name}` |
| 4 | Edit i18n.tsx 加 8 行（en + zh × 4 key） | M1.1 | ✅ |
| 5 | Edit DrawShell.tsx 3 处 toast 走 t() + import useI18n | M1.2 | ✅ |
| 6 | Edit DiagramDetailDrawer.tsx 占位 + import | M1.3 | ✅ |
| 7 | `find . -name "*_test.go" -path "*/pkg/*"` | 测试现有模式 | ✅ 没 sqlmock/sqlite/testcontainers |
| 8 | `go get github.com/DATA-DOG/go-sqlmock` | 加 test dep | ✅ v1.5.2 |
| 9 | Write `pkg/api/workspace/diagram_set_bindings_test.go` | M2 测试 | ✅ ~150 行 |
| 10 | `go test ./pkg/api/workspace/ -v` | 跑测试 | ❌→✅ 首次因 unused import `regexp` 编译挂；删 import 后 2 个 test PASS |
| 11 | `go build ./...` | 整库回归 | ✅ |
| 12 | `docker compose build frontend` | 验证 frontend 编译 | ⏳ 进行中 |
| 13 | Write 04 / 05 / commands.md | 闭环 | ✅ |
| 14 | `git commit -m "..."` × 3 + `git push` | 落地 | 待执行 |

## 失败 / 学到的

- **首次 go test 因 unused import 挂**：从前一个 helper file 复制 import 块时带了 `regexp`，但实际没用。Go 严格的 unused import 报错让这种问题在 compile 阶段就暴露。教训：复制粘贴时显式删无用 import
- **项目无 testcontainers**：考虑过给 P0-3 并发竞态写真 PG 集成测试，但项目当前无相应 infra；评估后跳过，留给将来统一搭测试 infra 时再补
