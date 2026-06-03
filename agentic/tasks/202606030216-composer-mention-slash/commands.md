# 命令与工具记录（Track B 后端）

task: 202606030216-composer-mention-slash

本文件只记录 Track B（后端，Go）在隔离 worktree 内执行的命令。前端 Track A 与
主控集成不在此列。**全程未碰 docker / live stack**（固定 container_name + 相对 bind
mount 会把主 DB 卷重指到空 worktree 目录抹数据）。验证只用 `go build` / `go test`。

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `go build ./pkg/api/drawchat/...` | 增量验证 drawchat DTO + resolver 编译 | 通过 |
| 2 | `go build ./...` | 全模块编译（候选端点 + skills 过滤 + resolver） | 通过 |
| 3 | `go test ./pkg/api/drawchat/... ./pkg/agent/tools/drawtools/... ./pkg/api/project/... ./pkg/api/diagramparadigm/... ./pkg/api/doccollection/... ./pkg/agent/` | 目标包单测 | 全部通过 |
| 4 | `go test ./pkg/api/doccreation/...` | doccreation 包单测 | 26 个 FAIL，**均为既有 fixture/schema 失配**（sqlite 测试库缺 `source_space_item_id` / `forked_from_diagram_set_id` 列），与本任务无关 |
| 5 | `git stash && go test ./pkg/api/doccreation/... \| grep -c FAIL: ; git stash pop` | 在 base（无本任务改动）复跑确认既有失败数 | base 同为 26，**本任务引入 0 个新失败** |
| 6 | `go vet ./pkg/api/drawchat/... ./pkg/agent/... ./pkg/api/project/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/doccollection/... ./pkg/api/agent/...` | 静态检查 | 无告警 |
| 7 | `gofmt -w`（drawchat dto/references(_test)、session、diagramparadigm service、agent filter test） | 格式化 | 已修，`gofmt -l` 干净 |
| 8 | `go test ./pkg/api/drawchat/... -run 'TestClipByBudget\|TestResolveReferences\|TestLoadCommandSkillPrompt' -v` | resolver 预算 + owner 校验 + 命令 skill 载入单测 | 全部 PASS |
| 9 | `go test ./pkg/agent/ -run TestListSkillsFiltered -v` | `/agent/skills` 过滤（target_type/engine/scope）单测 | PASS（含 sqlite `config->>'engine'` 验证） |
