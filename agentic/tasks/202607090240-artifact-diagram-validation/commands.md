# commands：artifact 架构图生成校验与历史回填

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "normalizeMermaidSource|buildPackageGraphMermaid|PublishDiagram|TextGenerationProvider|ValidateEngineSource|thumbnail_status|source_kind|ai_generated|DiagramPublisher" pkg internal cmd tests -S` | 搜索 artifact 生成、Diagram Set、校验与回填相关代码位置 | 成功，确认入口在 `pkg/artifact/handlers.go`，校验入口为 `pkg/diagramsets/thumbnail.go` |
| 2 | `sed -n '1,180p' agentic/tasks/202603100322-_template/commands.md` | 查找 commands 模板 | 失败，模板目录无 `commands.md` |
