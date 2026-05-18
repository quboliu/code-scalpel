# 01 需求分析 — 修正图源归属（diagram_sets 而非 documents）

## 文档信息

- Task ID: `202605181126-fix-diagram-sets-not-documents`
- 级别: A 级（修正上个任务的需求理解错误，多文件改动）
- 创建日期: 2026-05-18

## 一、需求背景

上个任务 [`202605181059-deploy-seed-overhaul`](../202605181059-deploy-seed-overhaul/) 把 `internal/bootstrap/templates/{mermaid,d2,graphviz,plantuml}/*` 137 个**图源文件**全部 fenced 进 markdown 入 `documents` 表。

**错了**：

- 这些是图源（`.mmd / .dot / .d2 / .puml`），语义上是「diagram」，应该进 `diagram_sets` 表 — 这样它们出现在 `/diagram-sets` 管理页和 `/draw` 模板库 modal 里，能直接打开渲染、编辑
- 包成 markdown 塞进 Documents 模块是把「源代码片段」误当成「文档」
- 错误根源：上个任务 03-design.md 选了方案 A，理由「数百行会污染 /draw 模板库 modal」是我自作主张的担忧，未与用户确认。代码注释「migrated to per-user default document collection as fenced markdown code blocks」其实只是历史占位想法，不应作为根因

用户决策（本任务起手就拿）：

1. **mermaid/d2/graphviz/plantuml → diagram_sets**（每文件一行，sourceKind=builtin）
2. **markdown → documents**（保持上个任务 markdown 部分的处理）
3. **删除** documents 表里那 137 篇 fenced 副本

## 二、目标与非目标

### 目标

1. 重写图源 seed 函数：从「fenced 入 documents」改为「直接入 diagram_sets，sourceKind=builtin」
2. 函数改名：`MigrateDiagramTemplatesToCollections` → `EnsureBuiltinDiagramSetsFromTemplates`（旧名误导）
3. 修 cmd/server/main.go 调用链
4. 当前 drawv3-smoke DB：SQL DELETE 已有 137 篇 fenced documents（按 icon 是 🧜🌳📐🌿 + tags 含 "sample" + "builtin" 精准识别）
5. 重启 server → 新 bootstrap 跑入 diagram_sets 表 137 行 builtin
6. 验证：`SELECT engine, source_kind, COUNT(*) FROM diagram_sets GROUP BY ...` 应是 6 原 builtin + 77+38+20+2=137 新 builtin = 143 builtin；documents 应是 20（markdown 部分保留）

### 非目标

- 不动 `MigrateMarkdownTemplatesToCollections`（这部分是对的）
- 不动 `EnsureSystemDiagrams`（6 个原 builtin 共存即可）
- 不动 compose / scripts / minio
- 不动 /draw 模板库 modal 现有分类（添加 137 个 builtin 后 UI 怎么呈现是下一个任务的范围）
- 不动 documents 表中真的 markdown 文档（icon 是 📋📖 的 20 篇保留）

## 三、影响范围

| 范围 | 影响 |
| --- | --- |
| `internal/bootstrap/migrate_diagram_templates.go` | 重写：fenced documents → diagram_sets builtin |
| `internal/bootstrap/migrate_markdown_templates.go` | 不动 |
| `cmd/server/main.go` | 改函数名调用 |
| DB diagram_sets | +137 行 builtin（6→143） |
| DB documents | -137 篇 fenced（删除）（157→20）|
| /diagram-sets 页 | 列表 +137 行 builtin（用户可见） |
| /draw 模板库 modal | 内置模板 +137 项（用户可见，可能需要 UI 调整但不在本任务范围） |
| smoke 回归 | V3 31 + saveas 8 应仍全绿 |

## 四、约束 + 风险

- DiagramTag 用 (DiagramID, Namespace, Tag) composite PK；本任务每行 diagram 加 2 个 tag（engine 名 + "sample"），namespace=user，locked=true（与 EnsureSystemDiagrams 同模式）
- name 需要含 engine 避免同名跨引擎冲突（已有 `ceshi.mmd` + `ceshi.dot` 等）— 沿用上次「`<basename> (<engine>)`」
- 删除 documents 时不要误删 markdown 那 20 篇（按 tags JSON 关键字精准识别）
- restart server 时 bootstrap 会顺手再尝试 seed 6 个原 builtin（idempotent，no-op）

## 五、验收

| ID | 描述 | 证据 |
| --- | --- | --- |
| F1 | go build 全仓通过 | shell |
| F2 | DB SQL：documents.COUNT = 20（仅 markdown） | psql |
| F3 | DB SQL：diagram_sets.COUNT(builtin) = 143（6+137） | psql |
| F4 | DB SQL：按 engine 验证 mermaid=20+1 / d2=77+1 / graphviz=38+1 / plantuml=2+1 / excalidraw=1 / drawio=1 | psql |
| F5 | puppeteer V3 31 + saveas 8 全绿不退化 | results.json |
| F6 | /diagram-sets 浏览器看到大量 builtin 行 | screenshot |
| F7 | 5 份文档 + commit + push | git log |
