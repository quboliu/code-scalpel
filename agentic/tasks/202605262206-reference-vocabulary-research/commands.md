| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "Understand|understand|CodeGraph|Code Graph|code graph|NodeKind|EdgeKind|NodeType|EdgeType|provenance|language" docs/research docs/adr docs/insights -S` | 搜索本仓库对参考项目的调研记录 | 成功 |
| 2 | `rg --files docs \| rg 'reference|understand|codegraph|CodeGraph|research'` | 定位参考调研文档 | 成功 |
| 3 | `date +%Y%m%d%H%M` | 生成任务编号 | 成功，任务编号为 `202605262206-reference-vocabulary-research` |
| 4 | `sed -n '520,610p' docs/research/reference-understand-anything-research.md` | 查看 Understand-Anything 图谱 schema | 成功 |
| 5 | `sed -n '610,760p' docs/research/reference-understand-anything-research.md` | 查看 Understand-Anything 增量、测试和借鉴点 | 成功 |
| 6 | `sed -n '1,240p' docs/research/reference-codegraph-research.md` | 查看 CodeGraph 定位、架构和词表设计 | 成功 |
| 7 | `sed -n '240,460p' docs/research/reference-codegraph-research.md` | 查看 CodeGraph MCP、安装器和检索设计 | 成功 |
| 8 | `web.search_query` | 外部检索 Understand-Anything 和 CodeGraph 官方资料 | 成功 |
| 9 | `web.open` | 打开 CodeGraph 官方知识图谱文档、Resolution 文档、Understand-Anything GitHub README | 成功 |
| 10 | `web.open raw.githubusercontent.com/.../types.ts` | 查看两个参考项目的类型定义源码 | 成功 |
| 11 | `mkdir -p agentic/tasks/202605262206-reference-vocabulary-research` | 创建本次调研交付目录 | 成功 |
| 12 | `apply_patch` | 写入交付记录和命令记录 | 成功 |
