# 05 交付总结与闭环 — 修复 `/diagram-sets` 列表只显 60/147

## 文档信息

- Task ID: 202605181145-fix-diagram-sets-list-empty
- 需求标题: 修复 `/diagram-sets` 页面只显示 60 条
- 日期: 2026-05-18
- 负责人: drawing-agent

---

## A. 变更说明部分

### A.1 改了什么

| 文件 | 改动 |
| --- | --- |
| `web/app/src/app/(dashboard)/diagram-sets/page.tsx` | `pageSize: 60` → `pageSize: 200`，加 2 行注释说明为何 200 + 指向 P5-γ 待办 |
| `pkg/api/diagramset/service.go` | `PageSize` 上限 100 → 500，注释说明管理页一次拉全的意图 |
| 新增 `docs/change/202605181145-fix-diagram-sets-list-empty/` | 5 份交付文档 + before.png / after.png + commands.md |

### A.2 为什么这么改

- 前端默认 `pageSize=60` + 页面没有任何分页 UI（无翻页器 / 无加载更多 / 无无限滚动）→ 147 条数据用户只能看到 60 条
- 后端 100 上限同时使「客户端绕过去单次拉全」也不可行
- 选择「一次拉全」是因为 builtin 库现在 ~150 条且增长缓慢，DiagramCard 是 CSS-only 视觉（无 mermaid 实时渲染），200 张渲染开销可接受
- 真正的分页 UI / 虚拟滚动留作 P5-γ 改进（已记入 03-design.md §9）

### A.3 改动了哪些文件

代码：

- `web/app/src/app/(dashboard)/diagram-sets/page.tsx`（1 行 + 2 行注释）
- `pkg/api/diagramset/service.go`（1 行 + 2 行注释）

文档：

- `docs/change/202605181145-fix-diagram-sets-list-empty/{01..05}.md`
- `docs/change/202605181145-fix-diagram-sets-list-empty/commands.md`
- `docs/change/202605181145-fix-diagram-sets-list-empty/before.png`
- `docs/change/202605181145-fix-diagram-sets-list-empty/after.png`

### A.4 配置 / 接口 / 数据变更

- 配置：无
- 接口：`/api/v1/diagrams` 的 `page_size` 校验范围 `[1,100]` → `[1,500]`，向后兼容
- 数据：无 schema 变更

### A.5 回滚预案

- `git revert <commit>` + 镜像 rebuild + restart server / frontend，2 分钟内可回滚
- 数据无副作用

### A.6 已知限制

- 单页一次拉 147+ 条，未来如果 builtin 库 > 500，需要再回来加分页 UI
- 完整分页 UI / 虚拟滚动留待 P5-γ

---

## B. 闭环验收部分

### B.1 需求是否完成

是。AC-1 ~ AC-5 全部通过。

### B.2 验收项逐条满足

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| AC-1 | `curl ?page_size=200` 返回 147 条 | 通过（`total=147 / items=147 / page_size=200`） |
| AC-2 | UI grid 渲染 147 张卡 | 通过（puppeteer DOM 实测 `cards=147`） |
| AC-3 | UI smoke 不回归 | 通过（31 pass · 0 fail · 31 total） |
| AC-4 | SaveAs smoke 不回归 | 通过（8 pass · 0 fail · 8 total） |
| AC-5 | 修前修后截屏对比 | 通过（before.png 60 张 / after.png 147 张） |

### B.3 验证证据

- `04-verification.md` §3 验证矩阵 + §4 症状级证据
- before.png / after.png（同目录）
- puppeteer 探测原始输出（apiCalls / DOM / consoleErrors）

### B.4 遗留问题

- 无阻塞遗留
- 待办：实装分页 UI / 虚拟滚动（P5-γ）

### B.5 上线建议 / 是否可发布

- 可发布。改动面 2 处单行 + 注释，回滚安全
- 镜像已 rebuild + 运行验证通过

### B.6 后续待办

- P5-γ：实装真实分页器（数字翻页 + page size 选择），或改 `useDiagramSets` 走无限滚动 + 累加
- 增加 server-side 排序选项
- 列表加 toolbar 操作（批量重索引 / 导出）
