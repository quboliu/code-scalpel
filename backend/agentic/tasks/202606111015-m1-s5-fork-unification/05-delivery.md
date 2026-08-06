# M1 S5 fork 统一交付总结

本任务完成 M1「统一资产内核」S5「fork 统一」：新增 assetcore step06，统一 fork 血缘列名并为 `skills`、`document_templates` 补 `forked_from_id`；模型层切换到 `ForkedFromID` / `ForkedFromVersionID`，Routine 资产表改为 `owner_id`；DiagramSet、Document、DiagramParadigm、Routine 重复 fork 均 fail-closed 并返回已存在副本 id；Document market fork 补记录发布 revision 帧；CopySkill 写入源 skill 血缘；Routine fork 只允许 public 上游，副本默认 private + paused。测试夹具旧列名已同步，完整报告已写入 `/tmp/m1-s5-report.md`。

验证已通过：`GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./...`；指定旧 fork 字段 grep 无匹配。未执行 git / docker。任务闭环。
