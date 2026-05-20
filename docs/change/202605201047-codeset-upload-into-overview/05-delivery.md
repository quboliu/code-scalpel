# 交付总结与闭环

## 文档信息

- Task ID: 202605201047-codeset-upload-into-overview
- 任务分级: A 级
- 日期: 2026-05-20

## 变更说明部分

### 改了什么

将代码集详情页下「上传」从独立标签页改为「概览」页里的上传弹窗：

1. 新增上传弹窗组件，封装原独立上传页的完整上传能力。
2. 概览页两处「上传源码」入口（页头按钮、任务时间线空状态按钮）由「跳转独立页」改为「打开弹窗」。
3. 代码集子导航移除「上传」标签。
4. 旧路由 `/codesets/[id]/upload` 改为重定向到概览页。
5. `dialog.tsx` 增加 `showCloseButton` 可选 prop，支持上传中隐藏关闭按钮。

### 为什么这么改

- 上传源码是低频一次性操作，不必长期占用顶层子导航标签位。
- 概览页本就有「上传源码」入口，收进弹窗符合「概览即操作中心」的交互预期，导航更精简。
- 旧路由保留并重定向，避免历史书签 404，与仓库既有做法（`analysis-templates` 等）一致。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/upload/upload-dialog.tsx` | 新增 | 上传弹窗组件，迁移原上传页全部上传逻辑与五态 UI |
| `web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx` | 重写 | 由独立上传页改为 `redirect()` 到概览页 |
| `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` | 修改 | 上传入口改为打开弹窗，新增 `uploadDialogOpen` state 与 `<UploadDialog>` |
| `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` | 修改 | `tabs` 删除 upload 项，移除 `UploadCloud` import |
| `web/app/src/components/ui/dialog.tsx` | 修改 | `DialogContent` 新增 `showCloseButton?: boolean` 可选 prop（默认 true，向后兼容） |

### 是否有配置变更/接口变更/数据变更

- 配置变更: 无。
- 接口变更: 无（上传后端调用链 `getUrl → uploadToS3 → confirm` 完全不变）。
- 数据变更: 无。
- 共享文件: `package.json` / `api.ts` / `i18n.tsx` 均未改动。`dialog.tsx` 为 UI 共享组件，本次仅做新增可选 prop 的向后兼容增强，对其它 6 处既有 Dialog 用法零影响。

### 是否需要回滚预案

需要但极简单。纯前端增量改造，`git revert <commit>` 即可完整还原独立上传页与子导航 tab，无数据迁移、无接口变更、无残留风险。

### 已知限制

- `layout.upload` i18n key 在移除 tab 后变为未引用。保留不删（零副作用，且删除会触碰共享 `i18n.tsx`、与并行任务冲突风险），可作为后续清理项。
- 部署级浏览器冒烟未在本任务执行，按约定由主 agent 集成后统一进行。

## 闭环验收部分

### 需求是否完成

完成。需求三项目标全部落地：上传不再是独立标签页、概览入口改为弹窗、旧路由重定向兜底。

### 验收项是否逐条满足

| 验收项 | 状态 | 说明 |
| --- | --- | --- |
| 1. 子导航不再出现「上传」标签 | 满足 | `layout.tsx` tabs 已删除 upload 项 |
| 2. 概览页点击「上传源码」打开弹窗 | 满足 | 页头与空状态两处入口均改为打开弹窗 |
| 3. 弹窗内可完成完整上传流程 | 满足（代码级） | 五态与调用链完整迁移；浏览器冒烟待集成 |
| 4. 上传成功刷新概览查询 | 满足 | `onSuccess` 同时刷新 `['project']` 与 `['jobs']` |
| 5. 访问旧路由自动重定向不 404 | 满足 | `upload/page.tsx` 为 `redirect()` 服务端组件 |
| 6. `npm run build` 通过 | 满足 | 全量类型检查无 error/warning |

### 验证证据

- `cd web/app && npm run build` 通过，无 error/无 warning。
- `/codesets/[id]/upload` 路由产物体积降至 154 B，与纯重定向路由一致，且路由仍存在于产物列表（不会 404）。
- 代码走查逐项确认见 `04-verification.md`。

### 遗留问题

- 部署级浏览器冒烟待主 agent 集成后执行（见 `04-verification.md` 待集成验证清单）。
- `layout.upload` 未引用文案 key 可作后续清理。

### 上线建议/是否可发布

- 代码已就绪，构建级验证通过。
- 按仓库调试纪律，缺少症状级（浏览器）验证前不标注「可直接发布」；建议主 agent 集成后按 `04-verification.md` 第「待集成验证」清单完成浏览器冒烟，确认无误再发布。

### 后续待办

1. 主 agent 集成后执行部署级浏览器冒烟。
2. 可选：清理未引用的 `layout.upload` i18n key。

## 集成注意事项（供主 agent）

- 本任务仅触碰 5 个文件，其中 4 个在 `codesets/[id]` 模块内，1 个为共享 UI 组件 `dialog.tsx`（仅新增向后兼容可选 prop）。
- 未改动 `package.json` / `api.ts` / `i18n.tsx`，与并行任务的共享文件冲突风险低。
- 若并行任务也改了 `dialog.tsx`，合并时注意 `DialogContent` 的 `showCloseButton` prop 与解构需保留。
