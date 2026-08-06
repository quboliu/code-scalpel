# 需求分析

## 背景

当前持续重构重点是减少 API module 之间的 concrete 耦合。扫描 `pkg/api` 后发现 `studio.Service` 仍直接依赖 `diagramset.Service`、`doccollection.Service`、`label.Service`，同时使用它们的 filter 类型和错误 sentinel。`CONTEXT.md` 已明确旧 `Studio` 概念作废，语义拆成 Bucket / 资产模块 / Market；但现有 `/studio/assets` 仍作为旧聚合入口存在，适合先做内部依赖收口，不改变外部行为。

## 目标

- 将 `studio.Service` 对 diagramset / doccollection / label concrete service 的直接依赖收口为窄 interface。
- 保持 `/studio/assets` 的 JSON、排序、分页、过滤、标签装饰行为不变。
- 让真实 diagram / document / label service 通过 adapter 接入 Studio。
- 补充最小测试，证明 Studio 可通过 fake adapter 测试，不需要装配三套 concrete service。

## 非目标

- 不删除 `/studio` 路由。
- 不重构 Studio 产品语义到 Bucket / 资产模块 / Market。
- 不改变 diagramset / doccollection / label module 的 public interface。
- 不处理安全漏洞告警。

## 用户故事

作为维护者，我希望 Studio 聚合 module 只依赖“列出图资产、列出文档资产、读取标签索引”这些能力，而不是知道三个 concrete service 的完整实现和 filter 类型。这样未来替换 Studio catalog 读模型时，不需要改 Studio 的排序、分页和标签装饰逻辑。

## 输入输出

- 输入：`pkg/api/studio/service.go`、diagramset/doccollection/label 的 Studio 查询方法、router service wiring、现有 handler 集成测试。
- 输出：Studio 内部窄 interface、concrete adapter、router wiring 调整、测试与验证记录。

## 影响范围

- `pkg/api/studio`
- `pkg/api/router.go`
- `agentic/tasks/202606241657-studio-asset-catalog-interfaces/`

## 约束

- 遵守 `AGENTS.md`：先分析、设计，再实施与验证。
- 文档使用新加坡中文。
- 不扩大到 Studio 产品语义迁移。
- 保持现有测试场景可通过。

## 风险

- adapter filter 翻译错误会影响搜索、发布状态、标签过滤。
- label not-found 语义若翻译错误，可能从“空结果不泄漏”变成 500。
- 现有 handler 测试仍用真实 service，需更新 wiring 但不能改变断言。

## 验收

- `pkg/api/studio/service.go` 不再 import `diagramset`、`doccollection`、`label` packages。
- `studio.Service` constructor 依赖 Studio 自己定义的 interface。
- router 通过 adapter 注入真实 diagram/document/label service。
- `go test -count=1 ./pkg/api/studio`、相关 API 包测试和 `go build ./cmd/server` 通过。
