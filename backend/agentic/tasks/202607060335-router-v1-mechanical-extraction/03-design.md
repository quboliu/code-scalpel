# 03 方案设计

## 文档信息

- Task ID: 202607060335-router-v1-mechanical-extraction
- 需求标题: `registerV1Routes` 机械抽取重构
- 日期: 2026-07-06
- 负责人: Codex

## 1. 设计目标

- 将 `registerV1Routes` 改为分阶段 orchestration。
- 新增扁平的 `apiInfra` 和 `apiServices` 私有结构体。
- 按原代码从上到下切分服务构造，避免依赖顺序变化。
- 中粒度拆分路由 registrar，handler 在各 registrar 内构造。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅抽取 handler 和 routes | 改动较小 | 仍保留巨大服务构造段，不能满足目标结构 | 否 |
| B | 按 infra、services、wire、routes 分阶段抽取 | 符合用户 spec，职责清晰 | 需要新增较多私有结构体字段 | 是 |
| C | 重建依赖注入容器 | 长期扩展性更强 | 非机械抽取，行为风险高 | 否 |

## 3. 最终方案

### 3.1 方案说明

- `registerV1Routes` 只保留流程编排。
- `buildInfra` 负责鉴权中间件、限流中间件、read model、runtime snapshot 和动态 provider。
- `buildServices` 创建 `apiServices` 并按连续代码片段委派给多个子构造器。
- `wireBackReferences` 只承载三条双向回线。
- `registerCodesetRoutes`、`registerAuthoringRoutes`、`registerAssetRoutes`、`registerSpaceRoutes` 负责 handler 构造和路由注册。
- `registerAgentRuntime` 和 `registerRenderProxyRoutes` 保持最后调用，参数取自 `svc` 和 `infra`。

### 3.2 选择理由

- 最接近用户给出的目标结构。
- 每个子构造器只移动原有连续片段，降低行为漂移风险。
- `apiServices` 使用扁平字段，避免引入新的生命周期或所有权抽象。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 抽取 infra 和 services 构造 | AFK | - | 1,3,4 | `go build ./...` |
| S-2 | 抽取 routes registrar 并保留 agent/render 子注册器 | AFK | S-1 | 1,2 | `go build ./...`、`go vet ./pkg/api/...` |
| S-3 | 补齐验证和交付记录 | AFK | S-2 | 1 | 检查任务文档 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | API v1 composition root 分阶段 | 私有结构和私有方法，不改变外部接口 |
| 接口 | 无 | method/path/request/response 不变 |
| 配置 | 无 | 不改配置读取语义 |
| 部署 | 无 | 不涉及部署 |
| 文档 | 任务记录 | 按仓库流程记录需求、现状、设计、验证和交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无变更。
- 请求: 无变更。
- 响应: 无变更。
- 兼容性: 保持兼容。

### 6.2 数据结构变更

- 仅新增私有 Go 结构体 `apiInfra` 和 `apiServices`，不影响数据库或公共 API。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 是。
- 数据兼容: 是。
- 部署兼容: 是。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 路由遗漏 | API 404 或中间件缺失 | registrar 内逐条搬移原调用 | 编译通过后人工审查注册集合 |
| 服务字段遗漏 | 编译失败或 agent runtime 缺依赖 | `apiServices` 扁平列出跨阶段依赖 | `go build ./...` |
| 条件装配变形 | AI/RAG/thumbnail 行为变化 | 条件判断原样搬移 | 代码审查 |

## 9. 回滚方案

### 9.1 回滚条件

- 构建或 vet 失败且无法在机械抽取范围内修复。
- 审查发现行为或路由集合发生变化。

### 9.2 回滚步骤

1. 回退本任务对 `pkg/api/router.go` 的改动。
2. 保留任务文档中的未闭环说明。
3. 重新按原函数片段设计更小的抽取切片。

### 9.3 回滚影响

- 回滚后仅恢复原上帝函数结构，不影响运行时功能。

## 10. 验证方案

### 10.1 构建验证

- 运行 `go build ./...`。

### 10.2 测试验证

- 运行 `go vet ./pkg/api/...`。

### 10.3 冒烟验证

- 本任务按用户要求不运行服务、docker、部署、e2e 或集成测试。

### 10.4 监控观察点

- 无生产发布和监控动作。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 代码文件仅改 `pkg/api/router.go`。
- 需补充事项: 无。
