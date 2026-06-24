# 03 方案设计

新增 `DocumentCommentThread` 与 `DocumentComment` 模型。Thread 保存 document/revision/anchor/status；Comment 保存 thread/body/parent/created_by。列表按 thread updated_at 倒序返回 thread + comments。

权限：

- list：readable。
- create/reply：owner/editor/commenter。
- resolve：owner/editor，或 thread creator。

UI：Workbench Doc 右侧新增评论面板，支持输入评论、查看 threads、回复和 resolve。
