# 01 需求分析

## 背景

上一切片已新增 `pkg/composerctx`，把 Composer 上下文解析的 kind/id 解释、owner-scoped + Fork-first、平台 system/builtin 例外、版本化范式、inline/handle、Plan field effects、command prompt 与预算 metadata 集中到共享 Module。用户要求按已确认迁移顺序持续推进，不再等待额外确认。

## 目标

1. 将 Cody / code-agent 的 `pkg/agent` 引用水合接入 `pkg/composerctx`。
2. 让 `pkg/agent` 只保留 Adapter：把结构化 `Result` 渲染回现有 agent query 文本。
3. 保持 `composeAskQuery`、`displayTextAndMetadataFromComposedQuery` 的外部行为稳定。
4. 删除或收窄旧 resolver 的浅 Implementation 测试，把核心解析语义交给 `pkg/composerctx` 的 Module Interface 测试。

## 用户故事

- 作为 Cody / code-agent 用户，我希望 `@` 引用和 `/` 命令行为保持不变，但后端解析规则和其他 surface 共享同一个真源。
- 作为后续维护者，我希望 `pkg/agent` 不再重复维护 owner 校验、版本查找、预算截断和 command skill prompt 查询。
- 作为后续 Adapter 迁移者，我希望 Cody / code-agent 先证明共享 Module 的接线方式可行，再迁 Draw 和 Doc Workbench。

## 非目标

- 不迁移 Draw Adapter。
- 不迁移 Doc Workbench Adapter。
- 不修改前端 Composer registry、候选端点或 UI。
- 不新增数据库结构，不修改生产配置或部署脚本。

## 输入输出

- 输入：`pkg/agent` 现有 `Reference`、`CommandInvocation`、`query`、`userID`、`gorm.DB`。
- 输出：保持现有 `composeAskQuery` 字符串形态；有命令或引用时追加命令块、引用块和用户问题块，无可注入内容时原样返回用户 query。

## 验收

1. `pkg/agent` 的 Composer 解析不再直接查询各资源表，而是通过 `pkg/composerctx`。
2. `pkg/agent` 的 Adapter 能渲染 command prompt、codeset handle、inline block、空正文、预算省略。
3. display metadata 仍能从组合后的 query 提取 command 与 reference chip 摘要。
4. `go test ./pkg/composerctx ./pkg/agent` 通过。
5. 任务文档、验证记录、交付记录和命令记录完整。
