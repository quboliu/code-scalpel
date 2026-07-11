# commands.md

| 序号 | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | grep timeseries/repo 查询 | 取证唯一漏网端点 | 成功 |
| 2 | curl 新号/admin timeseries 前后对比 | 症状级验收 | 159.1M→0 / admin 保留 |
| 3 | go test observability + make gate | 质量门 | 绿 |
| 4 | puppeteer 新号 Monitor | UI 复证 | tokens 0 / success — |
