# 现状分析

## 文档信息

- Task ID: 202605201047-codeset-upload-into-overview
- 日期: 2026-05-20

## 当前功能实现位置

### 1. 子导航 tab 定义

文件: `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`

`tabs` 数组定义了 7 个标签，其中第 2 项即「上传」:

```ts
{ href: `/codesets/${codesetId}/upload`, label: t('layout.upload'), icon: UploadCloud },
```

`UploadCloud` 图标从 `lucide-react` 引入，并被 tab 用到。`layout.upload` i18n key 仅此处使用。

### 2. 上传页

文件: `web/app/src/app/(dashboard)/codesets/[id]/upload/page.tsx`

`UploadPage` 客户端组件，核心逻辑:

- 状态: `file` / `step`（`select | uploading | confirming | success | error`）/ `progress` / `errorMessage`。
- `uploadMutation`: 依次调用 `api.upload.getUrl(projectId)` → `api.upload.uploadToS3(upload_url, file)` → `api.upload.confirm(projectId, object_key)`，按阶段更新进度。
- `onSuccess` 后 `queryClient.invalidateQueries({ queryKey: ['project', projectId] })`。
- `handleFileSelect`: 校验后缀 `.zip` 与大小 ≤ 100MB。
- UI: 左侧 `Card` 含 select/uploading/confirming/success/error 五态渲染；右侧 `Card` 为静态说明侧栏；顶部有面包屑导航。
- 文案全部走 `upload.*` 与 `common.*` i18n key。

### 3. 概览页的上传入口

文件: `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`

存在两处「上传源码」入口，均为 `<Link href={`/codesets/${projectId}/upload`}>` 包裹 `<Button>`:

- 页头右侧 CTA 区（约 267-272 行），按钮文案 `t('projectOverview.uploadSource')`。
- 任务时间线空状态（约 370-375 行），同样的按钮。

`UploadCloud` 图标已在该页 import。

## 关键代码路径与调用链

上传调用链（保持不变）:

```
用户选择 ZIP
  → api.upload.getUrl(projectId)     // 取预签名上传 URL + object_key
  → api.upload.uploadToS3(url, file) // 直传对象存储
  → api.upload.confirm(projectId, key) // 通知后端确认源码对象
  → queryClient.invalidateQueries(['project', projectId])
```

`api.upload.*` 定义在 `web/app/src/lib/api.ts`，本任务不改动。

## 与本次需求相关的模块/组件/配置

- `web/app/src/components/ui/dialog.tsx`: 已存在，基于 `@radix-ui/react-dialog`，导出 `Dialog / DialogContent / DialogHeader / DialogTitle / DialogDescription / DialogFooter / DialogTrigger / DialogClose` 等。`DialogContent` 默认 `max-w-lg`，自带右上角关闭按钮。
- `@radix-ui/react-dialog`: `web/app/package.json` 已声明 `^1.1.15`，无需新增依赖。
- i18n: `upload.*` 文案 key 在 `src/lib/i18n.tsx` 已齐全（中英双语，643-659 / 1402-1418 行）。`upload.title / chooseZip / maxSize / startUpload / uploading / confirming / success / successHint / uploadAnother / uploadFailed / errorFallback / selectZipError / sizeError / completePercent / keepOpen / kicker` 均可直接复用。
- `layout.upload` key（52/53、811/812 行）在移除 tab 后将变为未引用，可保留（不污染、零风险），不强制删除。

## 既有重定向做法（参考）

`web/app/src/app/(dashboard)/analysis-templates/page.tsx` 演示了旧路由重定向标准做法：服务端组件直接调用 `next/navigation` 的 `redirect()`，并加注释说明 task 与保留理由。本任务对 `upload/page.tsx` 沿用同款做法。

## 已知问题 / 注意点

- 上传弹窗在 `uploading`/`confirming` 阶段若被关闭，会中断流程；新弹窗需在这两阶段禁用关闭（`onPointerDownOutside` / `onEscapeKeyDown` 拦截 + 隐藏关闭按钮或拦截）。
- 概览页两处入口都要改，避免遗漏导致一处仍跳转旧页。
- 上传成功后概览页应同时刷新 `['project', projectId]` 与 `['jobs', projectId]`（原上传页只刷新了 project，因为它是独立页；收进概览后顺带刷新 jobs 更合理）。

## 可能受影响的上下游

- 仅代码集详情前端模块。无后端、无数据库、无接口变更。
- 历史书签 `/codesets/[id]/upload` 由重定向兜底。
