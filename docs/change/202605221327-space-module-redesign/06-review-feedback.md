# codex 评审意见与逐条处理

## 文档信息

- Task ID: 202605221327-space-module-redesign
- 日期: 2026-05-22
- 评审方: codex（`codex exec`，模型 `gpt-5.5`，read-only 沙箱）
- 评审对象: `03-design.md`（初版）
- 评审原文: `_codex-review-raw.md`

## 评审总体结论

codex 判断：技术路线「Space 持久化 + 复用 draw/doc-collection 前端能力」正确，但初版方案在破坏性文件管理、Markdown Live Preview、画布适配上存在阻塞级空洞，不建议直接进入实施，需先修订设计。

评审共 10 条：5 条【阻塞】+ 5 条【建议】。

## 逐条评估与处理

| # | 严重度 | codex 意见摘要 | 我方评估 | 处理 |
| --- | --- | --- | --- | --- |
| 1 | 阻塞 | 现有 `PlateEditor.tsx` 保存走 `valueToPlainText`，会丢失标题/列表/粗体/代码块等语义，「md 双向转换齐全」说法不实 | **成立**。已核实 `PlateEditor.tsx` 第 211-226 行 `valueToPlainText` 仅拼接纯文本，确实有损 | 采纳。`03-design.md` 5.1.1 改为：强制用 `plate-markdown` 的 `MarkdownPlugin` 序列化，禁止复用有损路径；补 Markdown 往返 golden test；设保真度门槛，不达标则 Live Preview 降级为实验功能 |
| 2 | 阻塞 | `(project_id, path)` 唯一索引不含 `deleted_at`，软删除后同名重建会被唯一约束挡住 | **成立**。GORM 软删除留行占用索引，当前无删除功能故未暴露 | 采纳。新增 6.6：迁移为部分唯一索引 `WHERE deleted_at IS NULL`；实施定级 P 级 |
| 3 | 阻塞 | 目录递归删除/重命名只查根节点 `profile_role`，会绕过子树内系统文件保护 | **成立**。含 `profile-card.md` 的目录会被整体删除/移动 | 采纳。6.4 改为：操作前锁定整棵子树，任一后代 `profile_role != ''` 或 `profile_group_id` 非空则整体拒绝 |
| 4 | 阻塞 | rename 只说更新 `path`，未提 `parent_id` / `name` 级联，会造成脏树结构 | **成立**。模型保留 `ParentID`，只改 path 会不一致 | 采纳。6.4 改为：目录 rename 在事务 + 行锁内同步更新自身与所有后代的 `path` / `name` / `parent_id` / `updated_by` / `updated_at` |
| 5 | 阻塞 | 删除/重命名缺乐观锁，多标签页会「旧视图删新内容」「旧路径覆盖新移动」 | **成立**。现有内容保存有 `base_revision_id` 冲突检测，删/改却没有 | 采纳。6.4 增 `expected_revision_id`，冲突返回 `409 space_conflict` |
| 6 | 建议 | draw 画布复用方向对，但适配复杂度被低估（initial 仅读一次、remount、autosave 回环、空/非法内容） | **成立**。`DrawIoCanvas` / `ExcalidrawCanvas` 确有这些边界 | 采纳。新增 5.3.1 画布适配层细则：`key` remount、防环路、空文件默认模板、非法内容降级、大文件处理 |
| 7 | 建议 | Phase 1 范围过大，风险集中 | **成立**。七类文件 + 三栏 + 表格 + 画布同期风险高 | 采纳。13 章拆出 Phase 1.5（画布与表格），Phase 1 缩为后端 file_kind + 壳 + Markdown 双栏/阅读 + CSV 文本 + d2 + 图像 |
| 8 | 建议 | SVG / diagram 注入 DOM 的 XSS 风险未提，mermaid 用 `securityLevel: loose` | **成立**。Space 新增用户上传 SVG 是新风险面 | 采纳。新增第十五章安全性设计：用户上传 SVG 用 `DOMPurify` 清洗；图表输出建议同样清洗 |
| 9 | 建议 | rename/delete 应有更严格 DTO（`from/to_path`、期望版本、`overwrite`、`dry_run`、错误码、路径编码） | **成立**。命令式 API 需要更明确契约 | 采纳。6.4 补全 `RenameItemRequest` 结构与统一错误码 |
| 10 | 建议 | 测试策略不够可执行 | **成立**。初版只列了笼统单测 | 采纳。11 章扩展为可执行测试清单：并发、级联、软删重建、子树保护、Plate 往返 golden test、画布空/非法/大文件 |

## 结论

codex 全部 10 条意见经核实均成立，**全部采纳**，无驳回项。`03-design.md` 已据此完成修订（修订点见各条「处理」列与 03 第十二章）。修订后设计已收敛，进入实施阶段。
