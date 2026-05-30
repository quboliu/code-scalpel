# 04-verification.md

## 验证范围

本阶段验证三个最终缺口：模板推荐理由、多目标 Space 发布验收、跨 namespace trace 可见性，并执行完整 Workbench Doc 回归。

## 静态与单元验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化与 doccreation 单测 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 通过。新增测试覆盖 `template_recommendation` 与 `namespace_chain`。 |
| 前端类型检查 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 通过。 |
| Publish smoke 语法检查 | `node --check scripts/workbench-doc-publish-smoke.mjs` | 通过。 |

## Docker 构建与健康检查

| 验证项 | 结果 |
| --- | --- |
| server/frontend 镜像构建 | 通过。 |
| smoke stack 启动 | 通过。 |
| API/前端健康检查 | API `200`，前端 `200`。 |

## 完整回归冒烟

| 验证项 | 结果 |
| --- | --- |
| Workbench Doc 基础 API | 通过，`pass=24 fail=0 total=24`。 |
| Workbench Doc 浏览器 | 通过。 |
| Space 发布 | 通过，`pass=25 fail=0 total=25`，新增同一 revision 发布到第二个 project Space。 |
| Doc/Draw | 通过，`pass=14 fail=0 total=14`。 |
| Preset | 通过，`pass=12 fail=0 total=12`。 |
| 协作者权限 | 通过，`pass=11 fail=0 total=11`。 |
| Citation/export | 通过，`pass=12 fail=0 total=12`。 |
| 模板泛化 | 通过，`pass=11 fail=0 total=11`。 |

## 专项结论

- `plan_json.template_recommendation` 已写入推荐模板、版本、理由、来源和 selected 状态。
- Workbench Doc 当前计划面板展示模板推荐理由。
- Proposal `patch_json.namespace_chain` 默认包含 `doc`，引用图表时包含 `draw`；前端 trace/evidence 面板展示 namespace badge。
- 同一 revision 已验证可发布到两个不同 project Space，metadata 中 document/revision 保持一致。

## 边界

- 模板推荐是 deterministic recommender，不是 LLM 语义推荐。
- Namespace chain 是 proposal metadata 第一版，不是完整 `agent_trace_events` execution graph。
- 自动发现项目、联网搜索、评论线程和实时协同仍属于 PRD 明确后置/范围外能力。
