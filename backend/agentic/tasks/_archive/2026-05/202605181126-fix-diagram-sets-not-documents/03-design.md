# 03 方案设计 — 修正图源归属

## 文档信息

- Task ID: `202605181126-fix-diagram-sets-not-documents`
- 日期: 2026-05-18
- 现状参见上个任务 [`202605181059-.../02-current-state.md`](../202605181059-deploy-seed-overhaul/02-current-state.md)；本任务不重复

## 一、最终方案

### A. 重写 `internal/bootstrap/migrate_diagram_templates.go`

- 函数名：`MigrateDiagramTemplatesToCollections` → `EnsureBuiltinDiagramSetsFromTemplates`
- 删除 `engineIcon` 辅助函数（diagram_sets 不存 icon；前端按 engine 渲染图标）
- 删除 fenced markdown 包装逻辑
- 新逻辑（伪码）：

```go
for spec in diagSpecs {
    entries = spec.FS.ReadDir(spec.Dir)
    for entry in entries {
        body = readFile(spec.Dir + entry.Name)
        title = basename + " (" + spec.Engine + ")"
        // 去重：(name, source_kind='builtin')
        if exists(diagram_sets WHERE name = title AND source_kind = 'builtin') continue

        row = DiagramSet{
            Name:        title,
            Engine:      spec.Engine,    // mermaid / d2 / graphviz / plantuml
            Source:      string(body),
            Description: "内置样例（来自 internal/bootstrap/templates/" + spec.Dir + "）",
            SourceKind:  models.DiagramSourceBuiltin,
            Author:      "system",
        }
        db.Create(&row)

        // 与 EnsureSystemDiagrams 同模式：user namespace 锁定的 tags
        for tagName in [spec.Engine, "sample"] {
            db.Create(&DiagramTag{
                DiagramID: row.ID, Namespace: "user",
                Tag: tagName, Weight: 1.0, Locked: true,
            })
        }
    }
}
```

不入 `diagram_index_jobs`（embedding 队列）— 当前 drawv3-smoke 没配 embedding provider，跳过 enqueue 避免堆积；后续如果要走全文检索再起独立任务。

### B. `migrate_markdown_templates.go` 不动

markdown framework + example 入 documents 是正确做法。

### C. `cmd/server/main.go`

```go
// 老：bootstrap.MigrateDiagramTemplatesToCollections(db, demoUser.ID)
// 新：（不需要 adminUserID，因为 builtin 是 system author）
bootstrap.EnsureBuiltinDiagramSetsFromTemplates(db)
```

### D. 当前 DB 清理（一次性 SQL）

```sql
-- 删除上个任务误入的 137 篇 fenced documents
-- 精准识别：tags JSON 同时含 "sample" 和 "builtin"，且 icon 是 4 个引擎图标之一
DELETE FROM documents
WHERE icon IN ('🧜', '🌳', '📐', '🌿')
  AND tags LIKE '%"sample"%'
  AND tags LIKE '%"builtin"%';

-- 验证 markdown 20 篇仍在
SELECT icon, COUNT(*) FROM documents GROUP BY icon;
-- 期望：📋 10, 📖 10
```

不在 bootstrap 加 cleanup（保持代码简洁，未来 reset DB 不会有这 137 篇）；当前部署一次性 SQL 处理。

### E. 部署流程

1. go build 验证
2. docker compose build server
3. docker compose up -d server（重启 server 容器，触发新 bootstrap）
4. 等就绪
5. 跑一次性 cleanup SQL
6. 查 DB 计数
7. smoke 回归

不需要清数据卷（diagram_sets 和 documents 在同一 DB 但不冲突；新 bootstrap 跑 builtin 入 diagram_sets 是 idempotent）。

## 二、回滚

```bash
git revert <本任务 commit>   # 函数体回滚
# 数据回滚：documents 表恢复 137 篇 fenced
# 简单做法：reset DB（清 .data-drawv3/postgres + up）让上个任务的代码状态 + 本任务回滚后跑一遍
# 但上个任务代码已回滚 → 实际不会再创建那 137 篇，需要从 .git 备份手动重塞
# 用户已确认本次「删除」即可，不考虑回滚还原数据
```

## 三、验证矩阵（同 01-requirements §五）

略 — 见 01。

## 四、commit 拆分

单 commit：

```
fix(bootstrap): 图源应入 diagram_sets 不是 documents（修正 task 202605181059 的需求理解错误）

- 重写 migrate_diagram_templates.go：函数改名 MigrateDiagramTemplatesToCollections
  → EnsureBuiltinDiagramSetsFromTemplates；逻辑从「fenced markdown 入 documents」
  改为「DiagramSet 行入 diagram_sets builtin」+ user namespace locked tags
- 删 engineIcon（diagram_sets 不存 icon）
- cmd/server/main.go 改函数名调用
- 当前 drawv3-smoke DB 一次性 SQL DELETE 137 篇 fenced documents
  （按 icon ∈ {🧜🌳📐🌿} + tags 含 sample + builtin 精准识别，markdown 20 篇保留）
- diagram_sets: 6→143（+77 d2 +38 graphviz +20 mermaid +2 plantuml）
- documents: 157→20（仅 markdown framework 10 + example 10）
- markdown_templates 部分不动（设计正确）
- V3 31 + saveas 8 全绿回归

task: 202605181126-fix-diagram-sets-not-documents
```
