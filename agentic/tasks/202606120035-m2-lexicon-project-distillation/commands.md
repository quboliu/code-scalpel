# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606120035` |
| 2 | `rg -n "三-2|唯一主源|source_readme|project|module|GraphReader|evidence|Prompt|prompt|bucket" docs/adr/0020-artifact-pipeline-and-lexicon.md pkg/lexicon` | 检索 ADR 与 lexicon 相关实现 | 成功，确认当前 ADR 缺少唯一主源段落，定位相关代码 |
| 3 | `rg --files pkg/lexicon agentic/tasks/202603100322-_template docs/engineering | sort` | 列出相关源码、模板与工程文档 | 成功 |
| 4 | `sed -n '1,260p' docs/adr/0020-artifact-pipeline-and-lexicon.md` | 阅读 ADR 0020 当前内容 | 成功 |
| 5 | `sed -n '1,240p' pkg/lexicon/types.go` | 阅读 lexicon 类型与接口 | 成功 |
| 6 | `sed -n '1,240p' pkg/lexicon/engine.go` | 阅读构建入口 | 成功 |
| 7 | `sed -n '1,420p' pkg/lexicon/extractor.go` | 阅读候选抽取逻辑 | 成功 |
| 8 | `sed -n '1,560p' pkg/lexicon/normalizer.go` | 阅读归一与 evidence 校验逻辑 | 成功 |
| 9 | `sed -n '1,240p' pkg/lexicon/neo4j.go` | 阅读 Neo4j 图谱读取实现 | 成功 |
| 10 | `sed -n '560,860p' pkg/lexicon/engine_test.go` | 阅读 normalizer 和 fake 测试结构 | 成功 |
| 11 | `sed -n '1,220p' pkg/lexicon/prompts/normalize_terms.md` | 阅读术语归一 prompt | 成功 |
| 12 | `sed -n '1,220p' agentic/tasks/202603100322-_template/01-requirements.md && sed -n '1,220p' agentic/tasks/202603100322-_template/02-current-state.md && sed -n '1,220p' agentic/tasks/202603100322-_template/03-design.md` | 阅读任务文档模板 | 成功 |
| 13 | `mkdir -p agentic/tasks/202606120035-m2-lexicon-project-distillation` | 创建任务目录 | 成功 |
| 14 | `apply_patch` | 写入 01/02/03 与 commands 初稿 | 成功 |
| 15 | `apply_patch` | 扩展 lexicon 类型、抽取流程、normalizer、engine、Neo4j、prompt 与单测 | 成功 |
| 16 | `gofmt -w pkg/lexicon/types.go pkg/lexicon/extractor.go pkg/lexicon/normalizer.go pkg/lexicon/engine.go pkg/lexicon/neo4j.go pkg/lexicon/engine_test.go` | 格式化 Go 改动 | 成功 |
| 17 | `GOCACHE=/tmp/code-scalpel-gocache go test ./pkg/lexicon` | 运行 lexicon 局部单测 | 成功 |
| 18 | `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 全量构建验证 | 成功 |
| 19 | `GOCACHE=/tmp/code-scalpel-gocache go test ./...` | 全量单测验证 | 成功 |
| 20 | `nl -ba pkg/lexicon/engine.go \| sed -n '25,80p'` | 抽取交付说明行号 | 成功 |
| 21 | `nl -ba pkg/lexicon/extractor.go \| sed -n '120,260p'` | 抽取交付说明行号 | 成功 |
| 22 | `nl -ba pkg/lexicon/normalizer.go \| sed -n '55,190p'` | 抽取交付说明行号 | 成功 |
| 23 | `nl -ba pkg/lexicon/engine_test.go \| sed -n '300,390p;650,735p'` | 抽取交付说明行号 | 成功 |
| 24 | `apply_patch` | 写入 04 验证、05 交付并补全命令记录 | 成功 |
| 25 | `apply_patch` | 写入 `/tmp/m2-fix6-report.md` 用户指定报告 | 成功 |
| 26 | `ls -l /tmp/m2-fix6-report.md` | 确认用户指定报告存在 | 成功 |
| 27 | `rg -n "ProjectTopology|NormalizeProject|graph_topology|module_concept|source_readme|m2-fix6" pkg/lexicon agentic/tasks/202606120035-m2-lexicon-project-distillation /tmp/m2-fix6-report.md` | 轻量检查关键实现和报告位置 | 成功 |
| 28 | `apply_patch` | 收紧项目桶 source_readme 只在已有结构主料时加入 | 成功 |
| 29 | `gofmt -w pkg/lexicon/extractor.go` | 格式化最后一次代码收紧 | 成功 |
| 30 | `GOCACHE=/tmp/code-scalpel-gocache go test ./pkg/lexicon` | 重新运行 lexicon 局部单测 | 成功 |
| 31 | `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 重新运行全量构建验证 | 成功 |
| 32 | `GOCACHE=/tmp/code-scalpel-gocache go test ./...` | 重新运行全量单测验证 | 成功 |
