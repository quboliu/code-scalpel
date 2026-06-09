# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent ×2 | IR 写入侧 + 契约侧基线勘探 | 成功，得 IR 已有 schema+校验结论 |
| 2 | Explore subagent | B 数据模型基线（ADR0013/7 asset/publish/fork/access 采用度）| 成功 |
| 3 | Read internal/models/{project,diagram_set,document,document_collection,diagram_template,skill}.go | 一手复核可见性字段 | 成功 |
| 4 | grep visibility=='project' 消费点 | 复核 DocumentTemplate project 档是否死 | 仅定义无消费，疑似定义即死 |
| 5 | grep 单对象守卫 + 列表谓词站点 | 抠 Slice 1 全站点 | 单守卫 7 处 + 列表谓词 20+ 处 |
| 6 | Edit ×（artifact/space/graph/generation/files/job）| Slice 1a：守卫改 access.CanRead + 加 import | 成功，7 处 |
| 7 | gofmt -w graph/generation service.go | 修 import 排序 | clean |
| 8 | go build ./... | Slice 1a 构建验证 | BUILD_OK |
| 9 | go vet（6 改动包）| 静态检查 | VET_DONE |
| 10 | Edit access/policy.go + test | 1b：加 VisibleClauseCol/VisibleScope + 测试 | 通过 |
| 11 | Edit observability×11 + doccreation×3 | 1b：Project 列表谓词收口 | build/vet/test 绿 |
| 12 | Edit 7 文件×14 处 | 1c：system 系范式/技能列表谓词收口 | build/vet 绿，7 包 go test 绿 |
| 13 | docker compose -p deployments up -d --build server | 部署验证 | server healthy |
| 14 | curl 三态验证（admin+user2，jobs/graph/列表/paradigms）| live 症状级 | 全过（见 04）|
| 15 | shred /tmp token | 清理凭证 | 完成 |
