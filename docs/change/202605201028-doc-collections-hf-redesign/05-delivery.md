# 交付总结与闭环

## 文档信息

- Task ID: 202605201028-doc-collections-hf-redesign
- 任务分级: A 级（多文件改动 + 样例数据迁移；无表结构、无对外接口变更）
- 日期: 2026-05-20
- 状态: ✅ 已闭环

---

## 第一部分：变更说明

### 1.1 改了什么

1. **合并重复文档**：把每个主题的 `xxx (框架)` + `xxx (示例)` 两条 `documents`
   记录合并为单一文档 —— 示例正文作 `markdown`，框架骨架入 `framework` 字段。
2. **浏览页改造**：`/doc-collections` 由单列行式列表改为 HuggingFace-Papers
   风格的卡片网格，每张卡片展示文档全文预览。
3. **详情页改造**：`/doc-collections/[id]` 由 Monaco 编辑器单栏改为两栏 ——
   左栏文档全文（阅读优先，可切换 Monaco 编辑），右栏常驻「功能模块」面板。
4. **模块面板**：把原来藏在右侧滑出抽屉 `AttachmentsDrawer` 里的
   框架 / 结构提取 / 格式规则 / 推理流，提升为详情页常驻右栏的堆叠模块卡片。

### 1.2 为什么这么改

- 同名「框架/示例」占两条目不合理：二者本应是「同一篇文档的正文 + 骨架」，
  `Document` 模型本就有 `framework` 字段，种子脚本却误拆成两篇。
- 参考 HF Papers 的「卡片墙浏览 + 论文详情右栏模块」交互，让文档集从
  「编辑器列表」转为「阅读优先 + 功能模块可扩展」的形态。

### 1.3 改动的文件

**后端**

- 新增 `internal/bootstrap/merge_doc_framework_example.go` —— 合并迁移
- 修改 `internal/bootstrap/migrate_markdown_templates.go` —— 种子改为每主题 1 篇
- 修改 `cmd/server/main.go` —— 新增 `MergeDocFrameworkExample` 启动调用

**前端**

- 重写 `web/.../doc-collections/page.tsx` —— HF 风格卡片网格浏览页
- 重写 `web/.../doc-collections/[documentId]/page.tsx` —— 两栏阅读优先详情页
- 新增 `web/.../components/doc-collection/DocSideModules.tsx` —— 右栏模块面板
- 删除 `web/.../components/doc-collection/AttachmentsDrawer.tsx` —— 被取代

**任务文档**

- `docs/change/202605201028-doc-collections-hf-redesign/` 全套 5 份 + commands.md

### 1.4 配置 / 接口 / 数据变更

- **数据变更**：`documents` 表样例数据 20 行合并为 10 行（删除 10 篇独立
  「框架」文档，其内容并入配对文档的 `framework` 字段）。**无表结构变更**。
- **接口变更**：无。文档相关 API 早已支持 `markdown` / `framework` /
  `attachments`，列表接口本就返回全文。
- **配置变更**：无。

### 1.5 已知限制

- 详情页编辑模式为 Monaco 源码编辑器（无并排实时预览）；实时预览通过切回
  「阅读」模式获得。符合「阅读优先 + 编辑切换」的既定决策。
- 像素级 HF 视觉走查未在本环境内完成（无浏览器），见 1.6。

### 1.6 回滚预案

见下方「第三部分」。

---

## 第二部分：闭环验收

### 2.1 验收项逐条核对

| ID | 验收项 | 结论 | 证据 |
| --- | --- | --- | --- |
| AC1 | 无 `(框架)`/`(示例)` 重复条目，每主题 1 篇 | ✅ | `documents` 10 行、0 后缀 |
| AC2 | 合并后 markdown=示例、framework=框架，不丢失 | ✅ | 抽样长度核对一致 |
| AC3 | 浏览页 HF 卡片网格，可搜索 / 标签筛选 | ✅ | 卡片网格 + 搜索框 + tag chips |
| AC4 | 详情页两栏，左全文（阅读优先可切编辑），右模块面板 | ✅ | `read`/`edit` 切换 + 两栏 |
| AC5 | 右栏含框架 + 结构/格式/推理模块，可运行 agent | ✅ | `DocSideModules`，抽取实测成功 |
| AC6 | 种子修正为每主题 1 篇合并文档 | ✅ | `migrate_markdown_templates.go` 已改 |
| AC7 | 构建通过 + 冒烟验证 | ✅ | 见 04-verification.md |

### 2.2 验证证据

- 合并迁移：`MergeDocFrameworkExample: 框架/示例文档已合并 merged=10`。
- 数据核对：`documents` 20 → 10，0 后缀标题，10/10 `framework` 非空。
- 抽取链路：合并后文档跑 structure 抽取 `doc-extraction LLM call success`。
- 页面：`/doc-collections` 与 `/doc-collections/:id` 均 HTTP 200。

### 2.3 遗留问题

- 无阻断性遗留。HF 风格的视觉细节建议用户在浏览器最终确认（见 2.5）。

### 2.4 上线建议 / 是否可发布

**可发布。** 用户报告的核心症状（同名重复条目）已修复并经数据核对证实；
UI 改造代码构建通过、页面服务正常。

### 2.5 后续待办

- 用户在浏览器走查 HF 风格视觉效果（卡片缩略、两栏排版、右栏模块）。
- 「后续可能追加别的模块」：`DocSideModules` 的 `MODULES` 数组可直接扩展。

---

## 第三部分：风险与回滚

### 3.1 风险评估

| 风险 | 等级 | 说明与缓解 |
| --- | --- | --- |
| 合并迁移误删 / 丢数据 | 低 | 迁移前已 `pg_dump` 备份 documents 表；删除前确保框架内容已写入配对文档；迁移后长度核对一致 |
| 合并迁移重复执行 | 低 | 幂等：合并后标题无后缀，再次运行 no-op |
| 旧逻辑硬编码 `(框架)`/`(示例)` 标题 | 低 | 已检索全仓，无此类逻辑 |
| 详情页编辑能力回归 | 低 | 保留 Monaco 编辑器，「编辑」切换可达 |

### 3.2 回滚方案

1. **前端**：`git revert` 本任务提交，重建 `frontend` 镜像 —— 即恢复旧浏览页 /
   详情页 / 滑出抽屉。
2. **数据**：合并迁移删除了 10 篇独立「框架」文档。如需恢复原始 20 行：
   ```bash
   psql -U postgres -d codescalpel -c "TRUNCATE documents;"
   psql -U postgres -d codescalpel < /tmp/dc-redesign-backup/documents_before_merge.sql
   ```
   或直接 `git revert` 后端提交并重启 —— 旧种子会重新生成 20 行配对文档。
3. 备份文件 `/tmp/dc-redesign-backup/documents_before_merge.sql` 为临时文件，
   长期保留建议转存到安全位置。

### 3.3 监控观察点

- 启动日志出现 `MergeDocFrameworkExample` 且无 `合并/删除...失败` 告警。
- `/doc-collections` 卡片数等于主题数（样例 10），无重复同名卡片。
- 文档抽取日志 `doc-extraction LLM call success` 正常。
