# 方案设计

## 候选方案

### 方案 A：新增独立 `symbol_glossary_terms` 表

优点是概念与符号完全隔离。缺点是 API、导出、权限、Space 登记都要扩一套，偏离用户明确要求的 `lexicon_terms.entry_kind`。

### 方案 B：在 `lexicon_terms` 加 `entry_kind` 并复用存储与 API

优点是变更面最小，保留术语册轨统一查询层，并能按 `entry_kind` 分域替换。缺点是需要调整唯一键与导出过滤。

## 最终方案

采用方案 B。

## 数据结构

- `models.LexiconTerm.EntryKind string`
- 常量：
  - `LexiconEntryKindConcept = "concept"`
  - `LexiconEntryKindSymbol = "symbol"`
- 稳定唯一维度调整为 `(project_id, entry_kind, scope, scope_ref, term)`。
- bootstrap 迁移在 AutoMigrate 前执行：若旧表存在，补列、删除旧唯一索引、创建新唯一索引；若表不存在，则由 AutoMigrate 创建完整结构。

## 引擎设计

`Engine.Build` 保持外部签名不变，但内部改为双阶段：

1. 概念阶段：沿用 `Extractor.Extract` 与 `Normalizer.Normalize`，写 `entry_kind=concept`。
2. 符号阶段：新增 `SymbolAnnotator`，从图谱符号候选恢复模块 / 文件 / 符号实现注解，写 `entry_kind=symbol`。

同一 run 内两阶段都成功才返回成功。结果中分开记录概念与符号计数、候选数、桶数、截断数。

## 符号册规模控制

- 模块级：按 `scope=module` 全量保留。
- 文件级 / 符号级：按重要度截断。
- 重要度排序：导出符号优先，其次频次高，其次路径和 term 稳定排序。
- 阈值通过 `SymbolGlossaryOptions` 配置，默认限制文件与符号数量，避免大项目爆量。

当前 `Candidate` 无显式 exported 字段，先以 `Kind` 包含 `export` / `public` / `api`，或首字母大写作为导出启发式；Neo4j 读取时保留现有 kind。

## 存储设计

- 新增 `Store.UpsertConceptTerms` 与 `Store.UpsertSymbolTerms`，内部共用 `upsertTermsByKind`。
- 删除逻辑按 `project_id + entry_kind + analysis_version` 和 `project_id + entry_kind + analysis_version <> current` 分域执行。
- `ListFilter` 增加 `EntryKind`，`ListAllTerms` 增加按 kind 查询方法。

## 导出设计

- `ExportMarkdown` / `ExportCSV` 继续用于概念层，调用前过滤 `entry_kind=concept`。
- 新增 `ExportSymbolsMarkdown` / `ExportSymbolsCSV`，列为 `term, definition, scope, scope_ref, evidence`。
- Artifact meta 保留旧 `files.markdown/csv`，新增 `files.symbols_markdown/symbols_csv`。

## API 与前端

- `ListLexiconFilter.EntryKind`
- `LexiconTermResponse.EntryKind`
- `/projects/:id/lexicon?entry_kind=concept|symbol`
- facets 按当前 entry_kind 过滤。
- 前端双 tab：概念术语显示 category/usage；符号册显示 scope_ref/定义/evidence，不显示 category/usage。

## 验证方案

- 单测覆盖 store 分域替换、符号截断、导出分流、handler 两段式成功判定。
- 全量执行 `GOCACHE=/tmp/codex-gocache go build ./...` 与 `GOCACHE=/tmp/codex-gocache go test ./...`。
- 在 `web/app` 执行 TypeScript 与 build。

## 回滚与发布

- 回滚：应用代码回滚即可；新增 `entry_kind` 列与四文件 artifact meta 为向前兼容字段，可保留。
- 灰度：先对一个分析版本触发 lexicon 轨，核对 `concept_count + symbol_count = term_count`，再扩到多项目。
- 监控：关注 lexicon 轨失败、Space 四文件缺失、符号截断量异常升高、API tab 查询空结果。
