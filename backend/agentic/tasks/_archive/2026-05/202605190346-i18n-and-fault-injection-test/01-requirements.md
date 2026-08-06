# 01 需求分析 — i18n 收口 + P1-5 fault injection 单测

## 文档信息

- Task ID: 202605190346-i18n-and-fault-injection-test
- 任务级别: A 级（前后端各 1 个 milestone）
- 日期: 2026-05-19

## 一段式需求

承接前置任务 [202605190252](../202605190252-draw-hash-thumbnail-drawer-fixes/)
和 [202605190202](../202605190202-diagramset-fusion-fixes/) 的两个遗留：

- **M1 i18n**：A 的 toast 文案 + C 的占位提示文案是中文硬编码，改成 `t('...')` 走 i18n
- **M2 P1-5 测试**：用 sqlmock 给 `BindDiagramSet` 的非 NotFound 错误路径补单测，关键校验
  "DB 偶发错误时不再静默吞，return 上抛"

## 范围

**M1 改动文件**：
- `web/app/src/lib/i18n.tsx`（en + zh 各加 4 个 key）
- `web/app/src/app/(dashboard)/draw/DrawShell.tsx`（3 处 toast 文案换 t()）
- `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`（占位文案换 t()）

**M2 改动文件**：
- 新增 `pkg/api/workspace/diagram_set_bindings_test.go`
- go.mod 引入 `github.com/DATA-DOG/go-sqlmock`（test-only dep）

## 不做

- 不做 P0-3 并发竞态测试（需真 PG，项目无 testcontainers infra，单为一个测试搭基础设施 cost/benefit 不划算；行为已在 M2 验证）
- 不动 i18n 其他大量中文硬编码（DiagramDetailDrawer 抽屉里的"名称""描述""标签"等是历史遗留，本任务范围外）
- 不动 backend i18n（项目后端无 i18n 体系）

## 验收

| ID | 项 | 通过条件 |
| --- | --- | --- |
| M1.1 | i18n.tsx 新增 4 keys × 2 locales = 8 行 | en/zh 字典 4 对 key/value |
| M1.2 | DrawShell.tsx 3 处 toast 走 t() | 切语言 locale='en' 看到英文 toast |
| M1.3 | DiagramDetailDrawer.tsx 占位走 t() | 同上 |
| M1.4 | frontend image 编译通过 | docker build pass |
| M2.1 | go test pkg/api/workspace pass | 全部测试通过，含新加的 fault injection |
| M2.2 | 测试模拟 DB 返回 `errors.New("connection lost")` | BindDiagramSet 返回该 error，不吞 |
| M2.3 | 测试覆盖 NotFound 路径 | BindDiagramSet 不返回 error，binding 仍然成功（version_id 为 nil） |

## 回滚

每个 milestone 一个 commit，git revert 单步回滚。M1 回滚后中文硬编码回归；M2 回滚后测试消失。
不动 schema、不动 API、不动数据。
