**评审结论**

方案方向可以成立，但**不建议直接进入实施**。需要先修订 `03-design.md`，尤其是后端文件管理语义、Plate Live Preview 的数据往返、draw 组件适配边界和安全验证。当前方案适合做为草案，不够细到可交给另一个 agent 稳定实施。

**主要问题**

1. 【阻塞】Markdown Live Preview 选 Plate 的依据过强。现有 [PlateEditor.tsx](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/components/doc-collection/PlateEditor.tsx:99) 只做了 `deserializeMd`，保存时走 `valueToPlainText`，会丢失标题、列表、粗体、代码块等 Markdown 语义，并不是“md 双向转换齐全”。修正方向：方案必须明确使用 `plate-markdown` 的可靠序列化能力，补充 Markdown 往返测试；否则 Live Preview 应降级为实验功能，不能作为 Phase 2 硬交付。

2. 【阻塞】删除/重命名接口设计不够安全。模型有软删除字段和 `(project_id, path)` 唯一索引，见 [project_space.go](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/internal/models/project_space.go:65)、[project_space.go](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/internal/models/project_space.go:92)。软删除后同路径重建可能仍被唯一索引挡住，方案里“软删除可恢复”说得太轻。修正方向：明确是软删、硬删、还是引入包含 `deleted_at` 的唯一约束迁移；并写清恢复流程。

3. 【阻塞】目录递归删除/重命名只提“`profile_role != ""` 禁止”，但必须检查整个子树。否则删除或移动包含系统文件的目录，会绕过单文件保护。修正方向：`DeleteItem` / `RenameItem` 先锁定目标子树，若任一后代 `profile_role != ''` 或关联 `profile_group_id`，整体拒绝。

4. 【阻塞】重命名/移动没有完整说明 `parent_id`、`name`、`path` 的一致性。当前树主要按 `path` 重建，但模型保留了 `ParentID`，目录级联只更新 path 会制造脏结构。修正方向：目录 rename 时同步更新自身和所有后代的 `path/name/parent_id/updated_by/updated_at`，并用事务与行锁保护。

5. 【阻塞】文件管理缺少乐观锁。现有内容保存有 `base_revision_id` 冲突检测，见 [service.go](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/service.go:302)。删除/重命名如果不带 `expected_revision_id` 或 `expected_updated_at`，两个标签页会出现“旧视图删除新内容”“旧路径覆盖新移动”的问题。修正方向：请求体增加期望版本字段，冲突返回 409。

6. 【建议】draw 复用方向成立，但适配复杂度被低估。`DrawIoCanvas` 的 initial XML 只在 iframe init 时读取一次，后续依赖 `apiRef.updateFromSource`，见 [DrawIoCanvas.tsx](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/draw/components/canvas/DrawIoCanvas.tsx:24)。`ExcalidrawCanvas` 还有尺寸稳定、remount、浅色主题等特殊处理，见 [ExcalidrawCanvas.tsx](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/draw/components/canvas/ExcalidrawCanvas.tsx:178)。方案应补充：切换文件时如何 remount/key、如何避免 autosave 回环、如何处理空文件默认模板、如何处理非法 JSON/XML。

7. 【建议】Phase 1 范围过大。七类文件打开、编辑、保存，加三栏重构、CSV 可编辑表格、drawio/excalidraw/d2 接入，风险集中。建议 Phase 1 缩小为：后端 file_kind + 前端组件壳 + Markdown/CSV 文本 + d2 预览；drawio/excalidraw 和 CSV 表格放 Phase 1.5 或 Phase 2。

8. 【建议】安全项遗漏。`PreviewPanel` 和 `GraphRenderer` 都会把 SVG 注入 DOM，见 [PreviewPanel.tsx](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/(dashboard)/draw/components/PreviewPanel.tsx:276)、[index.tsx](/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/components/graph-renderer/index.tsx:122)；Mermaid 还使用 `securityLevel: 'loose'`。方案应明确 SVG/diagram 输出的 XSS 风险边界、是否沿用既有风险、是否需要 sanitize 或 CSP。

9. 【建议】API 形态可以接受，但 `POST /items/rename` 更像 command API，需要更严格 DTO：`from_path`、`to_path`、`expected_revision_id/updated_at`、`overwrite=false`、`dry_run` 可选。`DELETE /items?path=` 对路径编码敏感，建议至少明确 URL 编码、最大长度、目录非空递归语义和错误码。

10. 【建议】测试策略还不够可执行。应补充后端并发测试、目录级联测试、软删除后同名创建测试、profile-card 子树保护测试、Plate markdown round-trip golden tests、drawio/excalidraw 空/非法/大文件测试、Playwright 症状级验证。

**总体判断**

技术路线“Space 持久化 + 复用 draw/doc-collection 前端能力”是正确的；但当前方案在破坏性文件管理、Markdown Live Preview 和画布适配上仍有阻塞级空洞。建议先修订设计，再进入实施。
