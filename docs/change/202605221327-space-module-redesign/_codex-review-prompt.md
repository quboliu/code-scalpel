你是资深架构评审专家。请严格、批判性地评审一份「设计方案」，不要写代码、不要修改任何文件，只输出评审意见。

## 评审对象

仓库内任务目录 `docs/change/202605221327-space-module-redesign/` 下：

- `03-design.md` —— 主评审对象（重新设计项目 Space 模块的方案）
- `01-requirements.md` —— 需求分析（评审时作为目标对照）
- `02-current-state.md` —— 现状分析（评审时作为事实对照）
- `_agy-ui-proposal.md` —— UI 设计方案（已整合进 03）

请先读这些文件，再结合实际代码评审。涉及的真实代码位置：

- 前端 Space 现状：`web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
- 后端 Space：`pkg/api/space/`（service.go / handler.go / dto.go）、`internal/models/project_space.go`
- 可复用的 draw 模块：`web/app/src/app/(dashboard)/draw/`（引擎注册表、CodeEditorPanel、canvas/DrawIoCanvas、canvas/ExcalidrawCanvas、PreviewPanel）
- 可复用的 Markdown 渲染：`web/app/src/components/doc-collection/MarkdownView.tsx`

## 背景约束

- 这是一个纯设计评审，方案敲定后会交由另一个 agent 在独立 worktree 分支实施。
- 硬约束：drawio / excalidraw / d2 / Monaco / Markdown 渲染必须「复用」既有实现，不得另起炉灶。
- 不引入对象存储实现；不破坏 profile-card.md 自动生成 pipeline 与 Overview 读取链路。

## 评审要求

请输出结构化评审意见，至少覆盖：

1. **技术正确性**：方案对现状代码的判断是否准确？复用 draw 画布组件到 Space「文件=revision」持久化模型的适配思路是否成立？有没有踩坑点被忽略？
2. **后端接口设计**：新增 `DELETE /items`、`POST /items/rename` 的设计是否合理？目录递归删除、目录重命名级联、系统文件保护、乐观锁、鉴权有没有漏洞？
3. **Markdown Live Preview 选型**：方案推荐用 Plate 而非 CodeMirror 6，这个取舍是否合理？
4. **缺失项**：方案有没有遗漏的关键设计点（错误处理、并发、性能、安全、i18n、可访问性、测试策略等）？
5. **分阶段计划**：Phase 1/2/3 的拆分与边界是否合理？有没有应该提前或推后的项？
6. **风险**：有没有被低估或遗漏的风险？

对每条意见请标注严重度：【阻塞】/【建议】/【可选】，并尽量给出具体的修正方向。最后给一个总体结论：方案是否可以进入实施，还是需要先修订。

请用中文输出评审意见。
