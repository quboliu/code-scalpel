# 方案设计

## 文档信息

- Task ID: 202605201047-codeset-upload-into-overview
- 日期: 2026-05-20

## 候选方案对比

### 弹窗实现方式

| 方案 | 描述 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A. 复用 `@/components/ui/dialog` | 抽出独立弹窗组件，内部封装上传逻辑 | 复用项目既有 Radix Dialog，风格统一、无新增依赖；逻辑内聚便于复用 | 需新增一个组件文件 |
| B. 在概览页内联写 Dialog | 把上传 state 与 JSX 直接塞进 `page.tsx` | 不新增文件 | 概览页已超 400 行，继续膨胀；可读性差 |
| C. 自写 modal | 手写遮罩层 + 定位 | 完全可控 | 重复造轮子，无障碍/动画都要自己处理 |

选定 **方案 A**。理由：项目已有成熟的 Radix Dialog 组件与依赖，抽独立组件让概览页保持精简、上传逻辑内聚可测。

### `/codesets/[id]/upload` 旧路由处理

| 方案 | 描述 | 结论 |
| --- | --- | --- |
| A. 删除路由文件 | 直接删 `upload/page.tsx` | 历史书签 404，不可取 |
| B. 改为 `redirect()` 重定向到概览页 | 服务端组件调用 `next/navigation` 的 `redirect` | 与仓库既有 `analysis-templates/page.tsx` 做法一致，零 404 风险 |

选定 **方案 B**。理由：仓库已有同款先例（`analysis-templates`、`graph-templates`），保持一致；保留路由文件兜底历史书签。

## 最终方案

### 1. 新增上传弹窗组件

新增文件: `web/app/src/app/(dashboard)/codesets/[id]/upload/upload-dialog.tsx`

- 放在 `upload/` 目录下，语义贴切（上传相关），与重定向后的 `upload/page.tsx` 同目录。
- 导出 `UploadDialog` 组件，props:
  - `projectId: string`
  - `open: boolean`
  - `onOpenChange: (open: boolean) => void`
- 内部完整迁移原 `UploadPage` 的上传逻辑：`file / step / progress / errorMessage` 状态、`uploadMutation`、`handleFileSelect / handleUpload / handleReset`。
- UI 改造为弹窗布局：去掉原页面的面包屑、侧栏说明 Card、外层 `max-w-5xl` 容器；保留 select/uploading/confirming/success/error 五态主体，放进 `DialogContent`。
- 上传成功后 `invalidateQueries` 同时刷新 `['project', projectId]` 与 `['jobs', projectId]`。
- 关闭行为约束：`uploading`/`confirming` 阶段禁止关闭（拦截 `onPointerDownOutside` / `onEscapeKeyDown`，并隐藏/禁用关闭按钮）。弹窗关闭时重置内部状态，便于下次打开重新开始。
- 文案沿用既有 `upload.*` 与 `common.*` i18n key，不改 `i18n.tsx`。

### 2. 概览页改造

文件: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`

- 新增本地 state `uploadDialogOpen`。
- 两处 `<Link href=".../upload"><Button>...</Button></Link>` 改为 `<Button onClick={() => setUploadDialogOpen(true)}>`。
- 页面末尾渲染 `<UploadDialog projectId={projectId} open={uploadDialogOpen} onOpenChange={setUploadDialogOpen} />`。
- 移除不再需要的 `Link` 引用（若其它处仍用则保留）—— 概览页 `QuickLink` 内部用 `Link`，故 `Link` import 仍保留。

### 3. 子导航移除「上传」tab

文件: `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`

- 从 `tabs` 数组删除 upload 项。
- 移除随之不再使用的 `UploadCloud` 图标 import。

### 4. 旧路由重定向

文件: `web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx`

- 整体替换为服务端组件，读取动态参数 `id` 并 `redirect(`/codesets/${id}`)`。
- Next.js 15 中 `params` 为 Promise，页面组件需 `async` 并 `await params`。
- 加注释说明 task 与保留理由。

## 变更点清单

| 序号 | 文件 | 变更类型 | 说明 |
| --- | --- | --- | --- |
| 1 | `codesets/[id]/upload/upload-dialog.tsx` | 新增 | 上传弹窗组件 |
| 2 | `codesets/[id]/page.tsx` | 修改 | 上传入口改为打开弹窗 |
| 3 | `codesets/[id]/layout.tsx` | 修改 | 子导航移除上传 tab |
| 4 | `codesets/[id]/upload/page.tsx` | 修改 | 改为重定向到概览页 |

## 接口/数据结构/配置变更

- 无后端接口变更。
- 无数据库变更。
- 无配置变更。
- 不改 `package.json`（`@radix-ui/react-dialog` 已存在）。
- 不改 `api.ts`（沿用 `api.upload.*`）。
- 不改 `i18n.tsx`（复用既有 `upload.*` key）。

## 兼容性影响

- 路由 `/codesets/[id]/upload` 仍可访问，自动重定向，历史书签不 404。
- 上传后端流程零变更。
- `layout.upload` i18n key 变为未引用但保留，无副作用。

## 回滚方案

本任务仅前端、纯增量改造，回滚简单：

1. `git revert <commit>` 即可恢复独立上传页与子导航 tab。
2. 或手动还原 4 个文件。

无数据迁移、无接口变更，回滚无残留风险。

## 验证方案

1. `cd web/app && npm install && npm run build` —— `next build` 全量类型检查通过。
2. 代码走查确认：子导航无上传 tab；概览页两处入口绑定弹窗；`upload/page.tsx` 为 `redirect`。
3. 部署级浏览器冒烟（打开弹窗、选 ZIP、上传成功、访问旧路由跳转）由主 agent 集成后统一执行，本任务在 04 文档注明「部署级验证待集成」。
