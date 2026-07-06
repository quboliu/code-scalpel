# 05 交付总结

## 文档信息

- Task ID: 202607060335-router-v1-mechanical-extraction
- 需求标题: `registerV1Routes` 机械抽取重构
- 日期: 2026-07-06
- 负责人: Codex

## 任务目标

对 `pkg/api/router.go` 中 `registerV1Routes` 做纯机械抽取，形成分阶段结构，并保持零行为变化。

## 交付内容

- `registerV1Routes` 已改为分阶段编排：`buildInfra`、`buildServices`、`wireBackReferences`、四组 `registerXRoutes`、`registerAgentRuntime`、`registerRenderProxyRoutes`。
- 新增 `apiInfra` 承载 auth、optional auth、rate limit、graph read model、runtime snapshot、LLM/embedding provider。
- 新增扁平 `apiServices`，并按原构造依赖顺序拆成 core、graph/files、diagram、doc/studio、asset、space、platform 子构造器。
- 三条双向回线集中到 `wireBackReferences`；`WithDocPromoter(docCollectionService)` 保持在 space 构造处。
- `r.graphSvc`、`r.diagramRunner`、`r.thumbnailRunner`、`r.generationProcessor` 仍在服务构造阶段赋值。
- 路由 handler 和 `RegisterRoutes` 调用被分组搬入 registrar；已有 `registerAgentRuntime` 与 `registerRenderProxyRoutes` 仍在最后调用。

## 验证结果

- `go build ./...`: 通过。
- `go vet ./pkg/api/...`: 通过。
- 未运行 docker、部署、集成测试或 e2e。

## 闭环结论

已完成纯机械抽取并通过用户指定自检。当前交付不包含行为、接口、配置或数据库变更。

Git 本地提交未完成：当前沙箱下 `.git` 为只读，`git add` 无法创建 `.git/index.lock`。
