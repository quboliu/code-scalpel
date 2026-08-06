# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent | 摸 replace_range 后端接入点 | 完整改动清单 |
| 2 | codex exec（设计讨论 + 复审）< /dev/null | 契约设计 + 实现复审 | text-context 锚定 + P0/P1 必修 |
| 3 | go build / go test（range 单测 5）| 后端编译 + 单测 | 全过 |
| 4 | curl 真后端冒烟（多轮）| replace_range 闭环 + byte-preserving | 精准、字节不变 |
| 5 | DB 日志（docker logs）| 调试纪律取证：定位"引擎只透传 goal" | 锁定根因 |
| 6 | puppeteer + chromium | UI 端到端 + Things 主题 + heading 截图 | 全通过 |
| 7 | ops/rebuild.sh server / frontend（多次）| 部署（含 re-seed skill）| healthy |
