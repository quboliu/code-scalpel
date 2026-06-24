# 现状分析

## 当前实现位置

- `pkg/api/artifact/service.go`
  - `Service` 字段包含 `generationService *generationapi.Service`。
  - `CreateRevisionRun` 仅做 nil 判断，然后调用 `s.generationService.CreateRevisionRunFromArtifact(artifactID, userID, comment)`。
- `pkg/api/generation/service.go`
  - `CreateRevisionRunFromArtifact` 承担真正的 revision 克隆逻辑：加载 artifact、校验项目写权限、加载原 generation run、校验 diagram set / version、校验 source job 和 fingerprint，再创建 pending run。
- `pkg/api/artifact/handler.go`
  - `CreateRevision` 仍需要 generation error sentinel 和 response mapper。
- `pkg/api/router.go`
  - 构造 `generationService` 后传入 `artifactapi.NewService`。

## 关键路径

1. artifact handler 接收 `POST /artifacts/:id/revisions`。
2. handler 调用 `artifact.Service.CreateRevisionRun`。
3. artifact service 转调 generation service。
4. generation service 创建新的 pending revision run。
5. handler 使用 generation response mapper 返回 HTTP 201。

## 已知问题

- artifact service 的 interface 暴露了过大的依赖：一个完整 `generation.Service` concrete module。
- artifact service 本身无法轻量测试 revision 转发行为；必须使用 generation concrete 或只靠 nil 分支。
- 该依赖不符合 locality：artifact 侧只关心 revision 创建，但 constructor 知道 generation 的完整实现类型。

## 上下游影响

- 上游：router service wiring。
- 下游：artifact revision HTTP endpoint。
- generation module：保留真实 implementation，不改内部规则。

## 可保留点

- handler 对 generation error sentinel 的 HTTP 映射暂时保留。
- generation response mapper 暂时保留。
- generation 内部 revision 克隆逻辑本身暂时不动。
