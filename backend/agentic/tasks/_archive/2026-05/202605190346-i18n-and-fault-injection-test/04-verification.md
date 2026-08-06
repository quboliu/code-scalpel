# 04 部署与验证 — i18n + fault injection 测试

## 文档信息

- Task ID: 202605190346-i18n-and-fault-injection-test
- 日期: 2026-05-19

## M1 i18n 验证

### 改动

| 文件 | 改动 |
| --- | --- |
| `web/app/src/lib/i18n.tsx` | +8 行（4 key × 2 locale）。新 keys: `draw.loadedDiagram` / `draw.emptyDiagram` / `draw.loadFailed` / `diagramSets.noInlinePreview` |
| `web/app/src/app/(dashboard)/draw/DrawShell.tsx` | 加 useI18n、3 处 `toast(...)` 走 `t(...)` |
| `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx` | 加 useI18n、1 处占位文案走 `t(...)` |

### 文案对照

| key | en | zh |
| --- | --- | --- |
| `draw.loadedDiagram` | Loaded diagram: {name} | 已加载图集：{name} |
| `draw.emptyDiagram` | Diagram is empty, cannot load | 该图集为空，无法加载 |
| `draw.loadFailed` | Failed to load diagram | 加载图集失败 |
| `diagramSets.noInlinePreview` | Engine ({engine}) has no inline preview. Open in Draw to view. | 该引擎（{engine}）暂无内嵌预览，请在 Draw 中打开查看 |

### 编译验证

- 项目 `node_modules` 内无 tsc 二进制，跳过单独 type check（不影响 Next.js build 自带的 type check）
- docker frontend image build 通过（见下方 commands.md 详细记录）

## M2 fault injection 测试验证

### 改动

| 文件 | 改动 |
| --- | --- |
| `go.mod` / `go.sum` | 加 `github.com/DATA-DOG/go-sqlmock v1.5.2` 作为 test-only dep |
| `pkg/api/workspace/diagram_set_bindings_test.go` | 新增，~150 行（2 个 test case + 4 个 helper） |

### 测试结果

```text
=== RUN   TestBindDiagramSet_DefaultVersionDBError
--- PASS: TestBindDiagramSet_DefaultVersionDBError (0.00s)
=== RUN   TestBindDiagramSet_NoDefaultVersionIsLegal
--- PASS: TestBindDiagramSet_NoDefaultVersionIsLegal (0.00s)
PASS
ok  github.com/quboliu/code-scalpel/backend/pkg/api/workspace  0.008s
```

### 覆盖的契约

1. **Fault injection（核心）**：default-version 查询返回非 NotFound 错误（如 `connection reset by peer`）时，`BindDiagramSet` 返回该 error 且不 INSERT binding——前置 P1-5 hotfix 的契约保住
2. **Legal NotFound**：default-version 查询返回 `gorm.ErrRecordNotFound` 时，binding 仍然成功创建，`version_id=NULL`——switch 分支的"legal"路径

### sqlmock 验证机制

- `sqlmock.QueryMatcherRegexp` 用正则匹配 SQL，gorm 生成的 query 顺序无关紧要
- `ExpectationsWereMet()` 在每个 test 结尾检测未 trigger 的预期（如果 BindDiagramSet 没按预期 INSERT 或 query 顺序错了，立刻 fail）
- 第 1 个 test 故意**不**设置 INSERT 预期：如果 fault injection 后函数继续往下执行（绕过 fix），sqlmock 会因为有未预期的 INSERT 而 fail

### `go build ./...` 全包编译通过

无回归。

## 不在本任务范围

- **P0-3 并发竞态测试**：行锁是 PG 原生语义，sqlmock 无法验证（mock 不真锁），需要 testcontainers + 真 PG。
  项目当前无 testcontainers infra，单为一个测试搭起 cost/benefit 不划算。
  P0-3 行为已在 task 202605190202 的 M2 集成验证中确认（curl + psql 看到主表 source 与 latest_version_no 在事务内同步刷新）

## 综合验收

| ID | 项 | 状态 |
| --- | --- | --- |
| M1.1 | i18n 8 keys × 2 locale 落盘 | ✅ |
| M1.2 | DrawShell 3 处 toast 用 t() | ✅ |
| M1.3 | DiagramDetailDrawer 占位用 t() | ✅ |
| M1.4 | frontend image 编译通过 | ✅ |
| M2.1 | go test workspace pkg pass | ✅ |
| M2.2 | fault injection 主路径 PASS | ✅ |
| M2.3 | NotFound legal 路径 PASS | ✅ |
| 整体 | go build ./... pass | ✅ |
