# 04 验证

## 一、单元验证（已完成）

新增 `pkg/artifact/mermaid_test.go`，9 个用例覆盖核心逻辑与边界：

| 用例 | 覆盖点 | 结果 |
| --- | --- | --- |
| Basic | 块前后缀、节点/边计数、count 降序、短名标签、ID 消毒 | PASS |
| Deterministic | 同输入两次调用产物完全一致 | PASS |
| FailOpenNoEdges | 有包无边 → ok=false（跳过） | PASS |
| FailOpenEmpty | 空证据 → ok=false | PASS |
| DedupAndSelfLoop | 重复边合并 count、自环丢弃 | PASS |
| EdgeCap | 超 MaxEdges 截断 + Truncated=true | PASS |
| Inject AfterH1 | 图谱章节插在 H1 后、正文保留、次序正确 | PASS |
| Inject Idempotent | 重复注入幂等 | PASS |
| Inject NoH1 | 无 H1 时前置 | PASS |

命令与结果：

- `go build ./pkg/artifact/...` → OK
- `go vet ./pkg/artifact/` → OK
- `go test ./pkg/artifact/` → `ok ... 0.020s`（含既有 orchestrator_test，未破）
- `go build ./...` → 全仓 OK（未碰坏 cmd/worker 等调用方）

## 二、症状级 live 验证（待执行）

> 单测通过 ≠ 症状级验证。需 rebuild generation-worker → 触发真实项目 profile 重生成 → 看产物。

计划：
1. rebuild `codescalpel-generation-worker`（pkg/artifact 编进该镜像）+ recreate。
2. 健康项目（go-dogfood：审计确认有完整包依赖）触发 `rerun?track=profile`，等成功。
3. 拉 `GET /projects/{id}/space/profile-card`，断言：顶部出现「架构总览（基于知识图谱）」+ 可渲染 mermaid，节点=包、边=imports/calls。
4. 退化项目（ts-zod：0 依赖边）触发后断言**无**该节（fail-open 生效）、生成不报错。
5. 前端 codeset 详情页截图确认 mermaid 渲染。

（结果回填本节）
