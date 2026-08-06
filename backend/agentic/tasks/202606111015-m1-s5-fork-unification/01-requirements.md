# M1 S5 fork 统一需求分析

## 背景

ADR 0019 已确定统一资产内核目标形态：fork 血缘字段统一为 `forked_from_id`，版本化资产额外记录 `forked_from_version_id`，fork 内容必须来自上游 published 帧，并且同一 owner 对同一上游仅允许一份活跃 fork。S1-S4 已完成 owner、visibility、published 指针和范式发布帧收敛，本任务承接 S5。

## 目标

- 新增 assetcore step06，幂等更名旧 fork 列，并为 `skills`、`document_templates` 补 `forked_from_id`。
- 模型层字段名与 GORM column tag 对齐新列。
- 收敛现有 fork 行为：DiagramSet、Document、DiagramParadigm 重复 fork fail-closed；Document fork 记录 published revision 帧；CopySkill 记录血缘；Routine 接通标准 fork。
- 更新测试夹具旧列名，补迁移、幂等、血缘和 Routine fork service 端到端测试。
- 全库清理指定旧字段名残留，并写 `/tmp/m1-s5-report.md`。

## 非目标

- 不创建 `pkg/assets` 通用内核包，留给 S6。
- 不实现 DocumentTemplate fork，只预备字段。
- 不跑 git、docker，不提交、不推送。

## 用户故事

- 作为资产 fork 使用者，我重复 fork 同一个公开上游时应收到明确错误，错误中包含已存在副本 id，避免悄悄产生多份副本。
- 作为后续统一资产内核的开发者，我可以依赖同名同义字段查询各类资产 fork 血缘。
- 作为 Routine 用户，我可以 fork 公开 Routine 到自己名下，默认禁用，避免 fork 后直接触发调度。

## 验收

- `go build ./... && go test ./...` 在 `GOCACHE=/tmp` 下实际执行。
- 指定旧字段名 grep 在 Go 文件中零命中，并包含 Routine 旧名检查。
- `/tmp/m1-s5-report.md` 包含文件清单、fork 行为对照、验证摘要、风险。
