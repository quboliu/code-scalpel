# 04 部署与验证 — 修正图源归属

## 文档信息

- Task ID: `202605181126-fix-diagram-sets-not-documents`
- 日期: 2026-05-18

## 一、构建

`go build ./...` 无输出 = 全仓通过（重写 `migrate_diagram_templates.go` + main.go 改函数名调用）。

`docker compose build server` ✅ `Image code-scalpel-server:drawv3 Built`。

## 二、部署

```bash
docker compose up -d server   # 重启 server，新 bootstrap 跑
until curl -sf http://localhost:8280/health > /dev/null; do sleep 2; done
```

server 启动日志：

```
INFO Seeded builtin diagram sets from templates/ count=137
```

## 三、一次性 SQL 清理 137 篇 fenced documents

```sql
DELETE FROM documents
WHERE icon IN ('🧜', '🌳', '📐', '🌿')
  AND tags::text LIKE '%"sample"%'
  AND tags::text LIKE '%"builtin"%';
-- 注意：原始 SQL 用 tags LIKE 失败（jsonb 不能直接 LIKE），改 tags::text 后通过
```

结果：`DELETE 137`。

## 四、最终 DB 计数

### diagram_sets（F3 + F4）

```
   engine   | source_kind | count 
------------+-------------+-------
 d2         | builtin     |    78    -- 77 templates + 1 原 EnsureSystemDiagrams 占位
 graphviz   | builtin     |    39    -- 38 + 1
 mermaid    | builtin     |    21    -- 20 + 1
 plantuml   | builtin     |     3    -- 2 + 1
 excalidraw | builtin     |     1
 drawio     | builtin     |     1
 mermaid    | user        |     1    -- saveas smoke 残留
```

**总 builtin = 143 行 = 137 from templates + 6 原占位 ✓**

### documents（F2）

```
 icon | count 
------+-------
 📖   |    10    -- markdown_examples
 📋   |    10    -- markdown frameworks
```

**总 = 20 ✓**（10 framework + 10 example，只剩真正的 markdown 文档）

## 五、puppeteer 回归（F5）

```bash
node scripts/draw-v3-ui-smoke.mjs       # → 31 pass · 0 fail
node scripts/draw-v3-saveas-smoke.mjs   # → 8 pass · 0 fail
```

零退化。

## 六、视觉证据（F6）

`shots/03-diagram-sets-AFTER.png` — `/diagram-sets` 页面：

- 顶部标签栏右上「全部引擎 / 全部来源 / **145 条**」
- 标签栏含 sample / d2 / plantuml / mermaid 等 builtin 引擎标签
- 卡片列表实际显示：
  - `saveas-puppeteer-...` (mermaid) — saveas 残留
  - `结构测试 (plantuml)` PLANTUML — 来自 `templates/plantuml/结构测试.puml`
  - `Server结构体 (plantuml)`
  - `静态资源提供 (d2)`
  - `输入&处理&管理&沉淀&输出 (d2)`
  - `软件工程的五大块 (d2)`
  - `角色转换2 (d2)`、`角色转换 (d2)`
  - 等等
- 卡片信息：name (engine) + 描述「内置样例（来自 templates/...）」+ 引擎 tag + sample tag + 🔒 builtin

`shots/01-documents-AFTER.png` — `/doc-collections` 页面：仅显示 20 行 markdown 文档（无 mermaid/d2/graphviz/plantuml fenced 副本）。

## 七、验收矩阵

| ID | 描述 | 结果 |
| --- | --- | --- |
| F1 | go build 通过 | ✅ |
| F2 | documents = 20 | ✅ |
| F3 | diagram_sets builtin = 143 | ✅ |
| F4 | 按 engine 1:1 | ✅ |
| F5 | V3 31 + saveas 8 全绿 | ✅ |
| F6 | /diagram-sets 视觉确认 | ✅ |
| F7 | 5 份文档 + commit + push | ⏳ 闭环 |
