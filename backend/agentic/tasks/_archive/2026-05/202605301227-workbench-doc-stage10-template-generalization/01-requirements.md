# 01-requirements.md

## 任务背景

Workbench Doc PRD 的 US-32 / US-33 仍未闭环：用户需要把成功文档泛化成可复用模板，并需要 agent 或系统帮助移除模板中的敏感项目内容，避免把具体项目 ID、路径、diagram id、citation provenance 等上下文泄漏到共享模板中。

## 任务目标

- 从 Workbench Doc 草稿或 revision 创建文档模板。
- 第一版提供 deterministic sanitize，不依赖真实 LLM：移除或替换项目特定 ID、citation footnotes、Workbench Doc diagram marker、明显 provenance 段落。
- 模板继续使用既有 document template/version 模型，不引入重复资产表。
- 前端在 Workbench Doc 提供“保存为模板”入口。
- 用 API/专项 smoke 验证模板创建、敏感内容清理和模板可复用。

## 非目标

- 不建设完整 `/document-templates` 管理页。
- 不调用真实 LLM 做语义级脱敏。
- 不处理所有企业级 DLP 场景；本阶段只清理 Workbench Doc 生成链路已知 provenance 和明显 UUID/脚注标记。

## 输入输出

- 输入：Workbench Doc draft id，可选 revision id、模板名称、slug、描述、是否 sanitize。
- 输出：新的 `document_template` 与 v1 `document_template_version`，模板 body markdown 已泛化。

## 影响范围

- 后端：`pkg/api/doccreation` 新增从草稿创建模板的聚合 API，复用现有 template 表。
- 前端：Workbench Doc 右侧控制区增加保存为模板面板。
- 验证：新增 Stage 10 smoke；回归现有 Workbench Doc smoke。

## 风险与约束

- Sanitizer 不能声称完成语义级敏感信息识别；只能清理规则覆盖范围内的已知来源。
- 新模板归属、可见性和系统模板只读边界必须不被破坏。
- 不能直接修改原草稿或 revision。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 从草稿保存模板 | API 能从当前 revision 创建 template + v1 version。 |
| AC-2 | 脱敏清理 | 输出模板不包含 source project id、diagram marker、citation footnote definition 等 Workbench Doc provenance。 |
| AC-3 | 前端入口 | Workbench Doc 有保存模板入口，能选择 sanitize。 |
| AC-4 | 复用验证 | 新模板可被 Workbench Doc plan 选用或 API 查询到版本。 |
