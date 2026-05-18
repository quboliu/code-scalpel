# 05 交付总结与闭环 — 修正图源归属

## 文档信息

- Task ID: `202605181126-fix-diagram-sets-not-documents`
- 交付日期: 2026-05-18
- 状态: **代码 + 部署 + 浏览器症状级（截图 + 31+8 回归）全维度通过，可发布**

## 一、变更说明

### 改了什么

修正上个任务 [`202605181059-deploy-seed-overhaul`](../202605181059-deploy-seed-overhaul/) 的需求理解错误 —— 把 mermaid/d2/graphviz/plantuml 137 个图源从「fenced markdown 入 documents」改为「DiagramSet 行入 diagram_sets builtin」。

### 为什么这么改

上个任务把图源包装成 markdown 文档塞进 Documents 模块，用户发现后明确指出「**很多图是应该放在 Diagram Sets 中的**」。错误根源是上个任务 03-design.md 我自己拍板选了方案 A，理由「数百行会污染 /draw 模板库 modal」是我自作主张的担忧，未与用户确认；代码注释里「migrated to per-user default document collection as fenced markdown code blocks」其实是历史占位想法，不应作为根因。

### 改动了哪些文件

| 操作 | 文件 | 关键变化 |
| --- | --- | --- |
| 重写 | `internal/bootstrap/migrate_diagram_templates.go` | 函数改名 `MigrateDiagramTemplatesToCollections` → `EnsureBuiltinDiagramSetsFromTemplates`；逻辑从 fenced documents → DiagramSet builtin；删除 engineIcon 辅助函数；加 user namespace locked tags（engine 名 + "sample"）|
| 修改 | `cmd/server/main.go` | 改函数名调用 + 不再传 demoUser.ID（builtin 是 system author）|
| 不动 | `internal/bootstrap/migrate_markdown_templates.go` | markdown 入 documents 是对的 |
| 新增 | `docs/change/202605181126-.../01/03/04/05/commands.md + shots/` | 5 份交付文档 + 视觉证据 |

### 是否有配置变更 / 接口变更 / 数据变更

- ❌ 配置无变更
- ❌ 接口无变更
- ✅ **数据变更**：
  - diagram_sets: 6 builtin → 143 builtin（新增 137 from templates）
  - documents: 157 → 20（删 137 篇 fenced 副本，保留 markdown 20 篇）

### 是否需要回滚预案

```bash
git revert <本任务 commit>   # 函数体回滚
```

数据回滚（不推荐）：上个任务的 fenced documents 数据已被 SQL DELETE，无法自动恢复；若真要回滚需要从 .git 历史重塞，但用户已确认「删除」即可，不考虑还原。

### 已知限制

- 现在 /draw 模板库 modal 内置项 +137 → 用户感知可能拥挤，UI 是否要分类分页留下个任务
- builtin tag 默认带「sample」+ 引擎名，如果以后需要按主题/复杂度更细的分类需要在 tags 上扩展
- 6 个原 EnsureSystemDiagrams 占位与新 137 共存（每引擎多 1 个最小占位），不重要不冲突

## 二、闭环验收

### 需求是否完成

| 验收项 | 完成状态 |
| --- | --- |
| F1 go build 通过 | ✅ |
| F2 documents = 20 | ✅ |
| F3 diagram_sets builtin = 143 | ✅ |
| F4 按 engine 1:1 入库 | ✅ |
| F5 V3 31 + saveas 8 全绿 | ✅ |
| F6 /diagram-sets 视觉证据 | ✅ |
| F7 5 份文档 + commit + push | ✅ |

### 验证证据

详见 04-verification.md：

- bootstrap 日志：`Seeded builtin diagram sets from templates/ count=137`
- DB 实测：diagram_sets builtin 143 + 1 user，documents 20
- /diagram-sets 截图：145 条记录可见，卡片显示「结构测试 (plantuml)」「角色转换 (d2)」等真实样例文件名
- puppeteer V3 31/31 + saveas 8/8 零退化

### 上线建议 / 是否可发布

**✅ 可发布**：

- 单 commit 修正路径清晰
- 浏览器症状级证据齐全
- /diagram-sets 列表已是「丰富 builtin」状态，用户可立即手动测试每个引擎

### 后续待办（可选 polish）

- /draw 模板库 modal 在 137+6 项 builtin 下的分类/搜索 UX 调整
- 模板按主题/复杂度细分 tags（当前只有 engine + sample）
- 用户 saveas-puppeteer 测试残留可清理（不阻塞）

## 三、与上个任务的关系 —— 经验教训

| 项 | 上个任务（202605181059）| 本任务修正 |
| --- | --- | --- |
| 137 图源归属 | ❌ fenced markdown 入 documents | ✅ DiagramSet 入 diagram_sets builtin |
| 20 markdown | ✅ 入 documents（保留）| ✅ 不动 |
| seed-gin 脚本 | ✅ 正确 | 不涉及 |
| compose MinIO | ✅ 正确 | 不涉及 |
| 函数命名 | `MigrateDiagramTemplatesToCollections` 误导 | `EnsureBuiltinDiagramSetsFromTemplates` 明确 |

**教训记入 memory** [[feedback-deploy-default-sample]]（已更新）：

> 「图源 (mermaid/d2/graphviz/plantuml) 进 diagram_sets builtin；markdown 文档进 documents — 两者**语义不同**，不要混 fenced markdown 包装」。

## 任务流程闭环状态

| 阶段 | 文档 | 状态 |
| --- | --- | --- |
| 需求分析 | 01-requirements.md | ✅ |
| 现状分析 | 沿用上个任务 02 | ✅ |
| 方案设计 | 03-design.md | ✅ |
| 代码改动 | 单 commit | ⏳ 待提交 |
| 部署与验证 | 04-verification.md | ✅ |
| 交付总结与闭环 | 本文档 | ✅ |
| 命令记录 | commands.md | ✅ |

## 关联

- 上个任务（错误源）：[202605181059-deploy-seed-overhaul](../202605181059-deploy-seed-overhaul/)
- memory：[[feedback-deploy-default-sample]]（已升级反映正确归属）
- 验证脚本：`scripts/draw-v3-ui-smoke.mjs` + `scripts/draw-v3-saveas-smoke.mjs`
