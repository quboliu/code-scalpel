# 03 方案设计

## 文档信息

- Task ID: 202606111035-m1-s6-unified-asset-core
- 需求标题: M1 S6 pkg/assets 内核与谓词收敛
- 日期: 2026-06-11
- 负责人: Codex

## 1. 设计目标

- `pkg/assets` 成为 owner / public / visible / mutate / fork guard / publish pointer 的唯一代码内核。
- 调用方通过 Scope 表达查询意图，不再拼写核心裸谓词。
- 行为保持不变，差异逻辑通过类型回调注入，不硬抽象。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只迁移旧 access/forkguard 包名 | 风险小 | 不能表达 PublishedOnly，也不能明显减少手写谓词 | 否 |
| B | 新建 Scope builder + 操作骨架，业务点逐处替换 | 语义集中，仍保留 GORM 灵活性 | 改动面较大，需要全量测试 | 是 |
| C | 引入完整 repository 抽象 | 封装最强 | 会重写业务数据访问，超出纯收敛重构 | 否 |

## 3. 最终方案

### 3.1 `pkg/assets` API

- `Scope(tableOrAlias string)` 创建默认列名 scope builder。
- `ScopeFor(ScopeColumns)` 支持自定义 owner / visibility / published 指针列。
- `Own(userID)` 输出 owner 谓词。
- `Public()` 输出 public 谓词。
- `Visible(userID)` 输出 own 或 public 谓词。
- `PublishedOnly()` 只对 public 分支追加 published 指针非空；Own 分支保持 owner 草稿可见。
- `Apply(db)`、`Gorm()`、`Clause()` 提供 GORM scope 与底层 SQL/args。
- `CanMutate(actor, owner uuid.UUID)` 使用 NOT NULL owner 语义。
- `ForkGuard` 复用旧 active fork 查询能力，移入 `pkg/assets`。
- `PublishPointer` 在事务内完成锁行、owner 校验、冻结指针、更新 visibility/published 指针；版本差异通过回调实现。

### 3.2 消费点策略

- public list 使用 `assets.Scope(...).Public()`；版本化公开列表追加 `PublishedOnly()`。
- visible list 使用 `assets.Scope(...).Visible(userID)`；版本化可见列表追加 `PublishedOnly()`，确保 public 分支不泄露未发布资产。
- owner-only mutate/list 能自然表达的使用 `assets.Scope(...).Own(userID)`；非资产或复合 ACL 特例保留裸谓词并在报告说明。
- fork guard import 从 `pkg/api/forkguard` 改为 `pkg/assets`。
- access import 从 `pkg/api/access` 改为 `pkg/assets`，旧包删除。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新建 `pkg/assets` 与单测 | AFK | — | 1,3 | `go test ./pkg/assets` |
| S-2 | 迁移旧 access/forkguard 调用 | AFK | S-1 | 1,3 | `go build ./...` |
| S-3 | 替换指定业务裸谓词 | AFK | S-2 | 1,2 | 相关包测试与全量测试 |
| S-4 | grep 核对、报告与闭环文档 | AFK | S-3 | 4 | grep 清单、`/tmp/m1-s6-report.md` |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `pkg/assets` | 新统一内核 |
| 代码 | 旧包删除 | `pkg/api/access`、`pkg/api/forkguard` 不保留双轨 |
| 代码 | 消费点收敛 | 指定业务模块改 Scope 调用 |
| 测试 | `pkg/assets` 单测 | Scope、ForkGuard、PublishPointer |
| 文档 | 任务文档与 `/tmp/m1-s6-report.md` | 记录 API、对照、残留、验证 |

## 6. 接口 / 数据结构 / 配置变更

- 接口变更: 无对外 API 变更。
- 数据结构变更: 无 schema 变更。
- 配置变更: 无。

## 7. 兼容性影响

- 向后兼容: 对外行为必须保持。
- 前端兼容: 不触碰前端。
- 数据兼容: 不触碰迁移与数据。
- 部署兼容: 不触碰部署脚本。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| Scope 组合语义错误 | 可见性回归 | 单测覆盖三态与 PublishedOnly，跑全量测试 | 测试失败、grep 残留 |
| PublishPointer 抽象过度 | publish 行为回归 | 只在自然贴合处接入；不贴合处保留类型实现 | 相关 publish 测试 |
| 裸谓词全清目标过宽 | 非资产业务被误改 | 只收敛指定资产业务；报告逐条说明保留原因 | grep 清单 |

## 9. 回滚方案

### 9.1 回滚条件

- 全量测试出现无法在本切片内定位的行为回归。
- Scope 无法表达既有语义且会引入权限风险。

### 9.2 回滚步骤

1. 撤回本任务代码改动。
2. 保留任务文档记录阻塞点。
3. 将无法收敛的谓词设计问题反馈到 ADR 后续切片。

### 9.3 回滚影响

- 回滚后业务行为恢复到 S1-S5 结束状态，但仍存在旧谓词散落问题。

## 10. 验证方案

- 构建验证: `GOCACHE=/tmp/go-build-cache go build ./...`。
- 测试验证: `GOCACHE=/tmp/go-build-cache go test ./...`。
- 核对验证: grep `visibility = 'public'`、`visibility IN`、`owner_id = ?` 等裸谓词。
- 冒烟验证: 本切片不触前端，使用全量 Go 测试和 SQL grep 作为最小必要验证。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅后端资产内核与指定消费点，不碰迁移、前端、git、docker。
- 需补充事项: 实施后在 `/tmp/m1-s6-report.md` 写完整收敛报告。
