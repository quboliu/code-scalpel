# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M'` | 生成本次纯问答任务的 task-id 时间前缀 | 成功，输出 `202606261053` |
| 2 | `nl -ba docs/hf-design-benchmark.md \| sed -n '16,32p'; nl -ba docs/hf-design-system.md \| sed -n '63,77p'` | 核对既有清单与设计系统参考优先级 | 成功，确认 `hugging-face-clone` 为同栈首选 |
| 3 | `mkdir -p agentic/tasks/202606261053-hf-reference-priority-answer` | 创建本次任务目录 | 成功 |
| 4 | `apply_patch` | 新增本任务最小交付文档与命令记录 | 成功 |

