# 05 交付总结与闭环 — i18n + fault injection 测试

## 文档信息

- Task ID: 202605190346-i18n-and-fault-injection-test
- 任务级别: A 级（前后端各一 milestone）
- 日期: 2026-05-19

## 变更说明

### 改了什么

| Milestone | 改动 | 目的 |
| --- | --- | --- |
| **M1 i18n** | 4 个 i18n key（en + zh 各 4 = 8 行）+ DrawShell 3 处 toast + DiagramDetailDrawer 1 处占位文案走 t() | 收口前置任务 202605190252（A toast）和 同任务 C 占位的中文硬编码 |
| **M2 fault injection 测试** | 引入 `go-sqlmock` test dep + 给 `BindDiagramSet` 写 2 个单测 | 给前置任务 202605190202 P1-5 hotfix 补覆盖性测试，防止未来重构再把 DB error 吞掉 |

### 改动的文件（5 个 + 1 个测试 + 文档）

后端：
- `go.mod` / `go.sum`（add `github.com/DATA-DOG/go-sqlmock`）
- `pkg/api/workspace/diagram_set_bindings_test.go`（新建）

前端：
- `web/app/src/lib/i18n.tsx`（+8 行）
- `web/app/src/app/(dashboard)/draw/DrawShell.tsx`
- `web/app/src/app/(dashboard)/diagram-sets/_components/DiagramDetailDrawer.tsx`

文档：5 份交付文档 + commands.md

### 是否有配置/接口/数据变更

| 类别 | 详情 |
| --- | --- |
| DB schema | 不动 |
| 公共 API | 不动（i18n 是前端纯文案；测试是 dev-only） |
| 配置 | go.mod 加一个 test-only dep，prod binary 无影响 |
| 数据 | 不动 |

### 回滚预案

2 个 commit，可独立 revert：
- M1 revert：中文硬编码回归
- M2 revert：测试消失（不影响生产行为）

### 已知限制

1. **i18n 未覆盖到 DiagramDetailDrawer 抽屉的其他中文硬编码**（"名称""描述""标签"等）。本任务范围只收口 A/C 加的硬编码；项目级 i18n 收口是未来独立任务
2. **P0-3 并发竞态测试没补**（决策：行锁要真 PG 验证，单为一个测试搭 testcontainers infra 不划算。P0-3 行为已在前置任务集成验证中确认）
3. **M2 测试只覆盖 BindDiagramSet 的 default-version 错误路径**。其他 fault injection 场景（Project lookup 失败、DiagramSet lookup 失败、Create binding 失败）暂未覆盖——优先级低，前置 hotfix 没改这些路径

## 闭环验收

### 需求是否完成

完成 8/8 验收项（详见 04-verification.md）：
- i18n 4 keys × 2 locale 落盘
- 4 处硬编码全部 t() 替换
- fault injection 主路径 + legal NotFound 路径都 PASS
- 整库 go build / docker build 通过

### 验证证据

- `go test ./pkg/api/workspace/` → 2 个新 test 全 PASS
- `go build ./...` → 全包通过
- docker frontend image rebuild → 成功

### 遗留问题

- 项目级 i18n 收口（DiagramDetailDrawer 等其他抽屉的中文）— 不在本任务范围
- P0-3 并发测试 — 待项目引入 testcontainers infra 时一并补
- 其他 BindDiagramSet 错误路径的 fault injection — 优先级低

### 上线建议

可发布。改动全部"加东西，不破坏旧的"：
- i18n key 是新加的，没改任何旧 key 的内容
- 测试是新加的，没改任何 production code
- sqlmock 是 test-only 依赖（go.mod indirect），prod binary 不打包

灰度：dev → staging → prod 顺序部署。无额外灰度需求。

### 后续待办

- 用户在浏览器切英文 locale 验证 toast / 占位文案是否真显示英文（CLI 内无法做完整 i18n 测试）

## 提交建议

2 个 commit 拆 milestone：

```text
feat(i18n): A toast + C 占位文案走 t()
test(workspace): BindDiagramSet 默认版本查询 fault injection
```

外加 04/05/commands 收口 commit。
