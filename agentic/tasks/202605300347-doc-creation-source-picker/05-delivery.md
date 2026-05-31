# 05 交付总结与闭环

- Task ID: 202605300347-doc-creation-source-picker
- 日期: 2026-05-30
- 任务类型: A 级功能迭代

## 变更说明

- Workbench Doc 右栏增加“项目来源”多选，复用现有项目列表 API。
- 创建 plan 时写入 `source_project_ids`；创建 plan 后继续调整来源、目标、语言、操作或模板时，生成建议前会 PATCH 同步 active plan。
- 当前计划摘要会标出“来源待同步”，避免 plan 创建后用户修改来源时误解为已经持久化。
- 后端 `GeneratePlan` 把来源写入 proposal `patch_json.source_project_ids` 与 `evidence_refs`，preview 显示来源范围。
- 后端 `ApplyProposal` 把来源写入 revision `source_project_ids`；旧 proposal patch 无来源时回退读取关联 plan。
- `GeneratePlan` / `ApplyProposal` 会重新校验来源项目可见性，避免权限变化后继续使用旧来源。
- `UpdatePlanRequest` 的 target/template UUID 字段改由 service 解析，支持空字符串清空可选 UUID，同时非法 UUID 仍返回 invalid request。

## 验证结果

- `/usr/local/go/bin/go test ./pkg/api/doccreation` 通过。
- 前端窄范围 `tsc --noEmit` 通过。
- Puppeteer 冒烟通过：选择来源生成并接受 proposal 后，proposal 与 revision 均持久化来源。
- 额外冒烟通过：先创建 `0 来源` plan，再选择来源后生成建议，验证“来源待同步”提示和生成前同步生效。

## 闭环结论

- 本任务已闭环。Doc Creation 具备跨项目来源选择和可审计的 plan → proposal → revision 来源延续链路。
- 后续真实 agent 生成、代码检索、联网证据检索仍是后续任务，不在本次闭环范围内。
