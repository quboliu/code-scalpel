# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 生成本次纯检索任务的 task-id 时间前缀 | 成功，输出 `202606261042` |
| 2 | `rg -n -i "huggingface\|hugging face\|hugging-face\|hf space\|spaces\|开源\|清单\|列表\|项目" agentic docs CONTEXT.md README.md . ...` | 初轮宽关键词检索 Hugging Face 与清单相关文档 | 成功，但结果过宽且输出被截断 |
| 3 | `rg -n -i "huggingface\|hugging face\|hugging-face\|hugging_face\|hf\\.co\|hf spaces\|huggingface\\.co" . ...` | 收窄检索 Hugging Face 相关文件内容 | 成功，定位 `docs/hf-design-benchmark.md` 与调研任务交付文档 |
| 4 | `rg --files . \| rg -i "hugging\|hf\|opensource\|open-source\|开源\|竞品\|调研\|research\|benchmark\|market\|space\|spaces\|清单\|list"` | 从文件名层面补充定位调研、benchmark、HF 相关文件 | 成功，确认候选文件 |
| 5 | `sed -n '1,120p' docs/hf-design-benchmark.md` | 阅读正式调研清单 | 成功，确认第 1 节为正式参照项目列表 |
| 6 | `sed -n '1,120p' agentic/tasks/202606211125-hf-frontend-clone-research/05-delivery.md` | 阅读原始速记调研结论 | 成功，确认分档清单 |
| 7 | `sed -n '1,120p' docs/hf-design-system.md` | 阅读后续实施参考源码路径 | 成功，确认 `_reference/` 与逐模式参考文件 |
| 8 | `mkdir -p agentic/tasks/202606261042-hf-research-list-lookup` | 创建本次纯检索任务目录 | 成功 |
| 9 | `apply_patch` | 新增本任务最小交付文档与命令记录 | 成功 |
| 10 | `nl -ba docs/hf-design-benchmark.md \| sed -n '1,36p'` | 获取正式清单精确行号 | 成功 |
| 11 | `nl -ba agentic/tasks/202606211125-hf-frontend-clone-research/05-delivery.md \| sed -n '1,45p'` | 获取速记版清单精确行号 | 成功 |
| 12 | `nl -ba docs/hf-design-system.md \| sed -n '60,92p'` | 获取本地参考源码路径精确行号 | 成功 |
| 13 | `apply_patch` | 补充记录精确行号查询命令 | 成功 |
| 14 | `git status --short` | 检查工作树，避免误触无关改动 | 成功，发现大量既有无关改动 |
| 15 | `git branch --show-current` | 确认当前分支 | 成功，当前分支为 `main` |
| 16 | `apply_patch` | 补充记录工作树检查命令 | 成功 |
