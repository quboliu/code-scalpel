# 03 方案设计

## 候选方案

### 方案 A：保留旧路径，只补能力

继续维护 `executeFreeFormFiltered`，把缺失的 memory、streaming、context window、live tool scope 等能力逐项搬进去。

优点：短期行为变化最小。

缺点：会复制统一 loop 的核心能力，后续每次 Agent Harness 进化都要改两套实现；复杂度继续扩散。

### 方案 B：Freeform Skill 进入统一 loop

把 Skill 的 prompt 和 allowed tools 都转换成 `options`，然后调用现有 `executeFreeForm`，由 `AgentLoop.RunFreeForm` 执行。

优点：复用既有 `skill_allowed_tools` 机制；与 QA / Draw 路径一致；删除重复执行路径后 locality 更好。

缺点：旧 planner 路径的 session metrics label 可能有细微变化，但外部功能不依赖该内部 label。

## 最终方案

采用方案 B。

新增一个小的内部 helper，负责准备 Freeform Skill 的 options：

- 输入：调用方传入的 `options` 与 `models.Skill`。
- 输出：新 options map。
- 行为：
  - 不原地污染调用方传入的 map。
  - 设置 `skill_mode=true`。
  - 设置 `skill_slug=<skill.Slug>`。
  - 当 `skill.Prompt` 非空时设置 `skill_prompt=<skill.Prompt>`。
  - 解析 `skill.AllowedTools`，当结果非空且不是单独的 `*` 时，设置 `skill_allowed_tools`。
  - 如果调用方已显式传入 `skill_allowed_tools`，保留调用方更窄的白名单。

`RunSkill` / `RunSkillGlobal` 的 `freeform` 分支改为：

```text
goal := inputJSON["goal"]
freeformOptions := prepareFreeformSkillOptions(options, skill)
go e.executeFreeForm(context.Background(), session.ID, projectID, goal, freeformOptions)
```

## 实施切片

1. 提取 Freeform Skill options helper。
2. 改 `RunSkill` / `RunSkillGlobal` 的 `freeform` 分支为 `executeFreeForm`。
3. 删除不再被调用的 `executeFreeFormFiltered` 与 `executeFreeFormWithExecutor`。
4. 若删除后 `executeToolStepWithExecutor` / `executeParallelToolsWithExecutor` 无引用，也一并删除。
5. 增加单测覆盖 helper 规则与 `RunSkillGlobal` session 创建不回退。

## 接口与数据结构

无外部接口变更。

无数据库结构变更。

## 兼容性

- `allowed_tools=["*"]` 语义保持为不收窄工具集。
- `allowed_tools=[]` 语义保持为不额外收窄工具集。
- 调用方显式设置的 `skill_allowed_tools` 优先，避免把更窄的表面白名单放宽。
- `Skill.Prompt` 注入行为保留。

## 回滚方案

如发现线上行为异常，可回滚本次 commit，恢复旧 `executeFreeFormFiltered` 路径。由于没有数据库迁移和 API 变更，回滚只涉及代码。

## 验证方案

- 运行 `go test ./pkg/agent ./pkg/api/doccreation`。
- 运行 `git diff --check`。
- 如后续需要浏览器侧验收，可重启 API 容器后，在 Doc Workbench 触发一次文档生成，观察 session 可完成并返回 preview markdown。
