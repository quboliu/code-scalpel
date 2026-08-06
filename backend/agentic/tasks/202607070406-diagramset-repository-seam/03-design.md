# 03 方案设计

## 文档信息

- Task ID: 202607070406-diagramset-repository-seam
- 需求标题: diagramset 引入 Repository seam
- 日期: 2026-07-07
- 负责人: Codex

## 1. 设计目标

- 以 `pkg/api/diagramset/repository.go` 为唯一合约，实现 GORM Repository。
- Service 只依赖 `Repository`，不直接持有 `*gorm.DB`。
- 事务内通过 tx-bound Repository 复用同一批方法。
- 保留 handler、DTO、models、thumbnail store 与 HTTP 行为不变。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 按现有 `Repository` interface 新增 `gormRepository`，Service 只调用 repo | 与已 seamed 域一致；改动机械；可验证 | 需要逐个搬迁查询链 | 是 |
| B | 只给 Service 包一层局部 helper，仍保留 `*gorm.DB` | 改动少 | 没有形成真正 seam；不满足合约目标 | 否 |
| C | 扩展 service 方法接收 `context.Context` | context 更完整 | 改 handler 签名，超出范围且改变 API 内部调用面 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `gormRepository`，每个方法把当前 Service 中对应 GORM 链原样迁入，并用 `r.db.WithContext(ctx)`。
- `WithinTx` 使用 `r.db.WithContext(ctx).Transaction`，callback 传入 `&gormRepository{db: txDB}`。
- `Service` 字段改为 `repo Repository`，`NewService` 接收 `Repository`。
- Service 内业务判断、错误映射、queue/embedder/thumbStore 逻辑保留在原位置。
- 没有 ctx 参数的 Service 方法在调用 repo 时显式传 `context.Background()`。
- router 和 diagramset tests 改为 `NewService(NewGormRepository(db))`。

### 3.2 选择理由

- 用户已提供完成评审的 interface，采用该 interface 可避免重新设计。
- 查询链移动到 repository 后，diagramset 与 generation 等域的 seam 风格一致。
- tx-bound repository 可让同一方法在普通 DB 与 transaction 内透明复用。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 新增 GORM Repository | AFK | — | US-1, US-4 | 编译确认 interface 方法完整 |
| S-2 | Service 改用 Repository | AFK | S-1 | US-1, US-2, US-4 | `go test -count=1 ./pkg/api/diagramset/...` |
| S-3 | 更新 wiring 与测试构造 | AFK | S-1 | US-3 | `go build ./cmd/server` 与 diagramset 测试 |
| S-4 | 指定验证闭环 | AFK | S-1,S-2,S-3 | US-2 | 四条指定命令全通过 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | diagramset persistence seam | `Service` 依赖 `Repository`，GORM 细节进入 `gormRepository` |
| 接口 | Go 内部构造函数 | `NewService(*gorm.DB)` 改为 `NewService(Repository)` |
| 配置 | 无 | 不改运行配置 |
| 部署 | 无 | 不改部署脚本 |
| 文档 | task docs | 按仓库工作流记录需求、现状、设计、验证、交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: Go 内部 `diagramset.NewService`
- 请求: 不适用
- 响应: 不适用
- 兼容性: HTTP handler 不改；内部调用点同步调整。

### 6.2 数据结构变更

- 无数据库 schema、model 字段或 DTO 变更。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: HTTP API 与业务行为保持。
- 前端兼容: 无影响。
- 数据兼容: 无数据迁移。
- 部署兼容: server build 需通过。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 迁移查询链时改变可见性 scope | 权限泄漏或误 404 | 原样复制 `assets.Scope` 调用，跑访问策略测试 | diagramset 访问策略测试 |
| 事务内方法未绑定 tx DB | 写入不再原子 | `WithinTx` callback 传 tx-bound repository | version/publish 测试 |
| 删除或改动禁止文件 | 扩大任务范围 | 只改指定 service/router/test/repository_gorm 和 task docs | `git diff --name-only` |

## 9. 回滚方案

### 9.1 回滚条件

- 指定验证无法通过。
- 查询行为出现非机械差异且无法在本任务内证明安全。

### 9.2 回滚步骤

1. 丢弃本任务对 diagramset seam 文件的工作树改动。
2. 保留已存在的 `repository.go` 合约不变。
3. 恢复 router/test 构造为旧 DB 直传形式。

### 9.3 回滚影响

- 回到 Service 直持 `*gorm.DB` 的状态；不影响数据库数据。

## 10. 验证方案

### 10.1 构建验证

- `go build ./cmd/server`
- `go build ./...`

### 10.2 测试验证

- `go vet ./pkg/api/diagramset/...`
- `go test -count=1 ./pkg/api/diagramset/...`

### 10.3 冒烟验证

- 本次为 backend seam，无 live HTTP 冒烟要求；以现有 diagramset service tests 覆盖关键行为。

### 10.4 监控观察点

- 无生产发布。本地关注 build/test 输出。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Repository seam 和构造 wiring，不改业务语义。
- 需补充事项: 无。
