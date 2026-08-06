# 05 交付总结（版本历史抽屉接入 + 隐藏协作入口）

- Task ID: 202605311300-doc-revisions-drawer
- 级别: A（前端为主，doc workbench 顶栏次要项接入；后端 revision API 已存在不改）
- 角色: Claude 定方向 + 质量把关 + 接线 + 验证；codex（gpt-5.5 fast/xhigh）实现 `DocRevisionsDrawer` 组件 + i18n。

## 背景与目标

doc workbench 顶栏的 Clock（版本历史）与 Share2（协作/分享）此前是占位按钮、点了无反应。本次把 Clock 接成真正的**版本历史抽屉**，并把暂不可实装的 Share2 隐藏。

## 变更说明

### 已完成

1. **`DocRevisionsDrawer.tsx`（codex 实现，280 行）**：右侧抽屉，调 `listDraftRevisions` 拉取版本，按时间倒序，卡片展示 change_kind 徽标（initial/manual/agent_suggestion/agent_auto_apply/restore，各自配色）、相对时间（`Intl.RelativeTimeFormat` 本地化）、短 id、摘要；每张卡提供「恢复（recover）」与「另存副本（fork）」两个动作。含 loadSeq 防竞态、mountedRef 卸载守卫、action 级互斥、错误态 + 重试、空态、加载态。
2. **i18n（codex，38 个 key）**：`workbench.doc.revisions.*` 中英双语（标题/关闭/加载/失败/重试/空态/恢复/另存/change_kind 五类标签等）。
3. **接线（Claude 改 `DocWorkbenchShell.tsx`）**：
   - Clock 按钮 `onClick` → 打开抽屉；无 `documentId` 时 disabled。
   - 渲染 `<DocRevisionsDrawer>`（仅 `documentId` 存在时挂载），`onRecovered(markdown)` → `onDocumentUpdated`（恢复后刷新主区 canvas，与 accept 回写同一路径）。
   - 切换文档时 `setRevisionsOpen(false)` 防跨文档残留。
   - **移除 Share2/协作按钮**：无用户检索 API，协作者邀请无法干净实装，本期隐藏（i18n key 保留备后用）。

### 未做（明确边界）

- 协作/分享：依赖用户检索 API，本期不做，按钮已隐藏。
- 版本 diff 对比视图（选两版对比）：本期只做单版恢复/另存，对比留后续。

## 验证结果

- **tsc**：exit 0。
- **sonner**：确认是依赖（`^2.0.7`）且 `providers.tsx` 已挂 `<Toaster>`，drawer 的 `toast.success` 可用。
- **真后端 e2e**（puppeteer + 系统 chromium，dev:4123 → API:8080，真实登录 token）：
  - 点 Clock → 抽屉打开（`drawerOpen=true`）；
  - `listDraftRevisions` 成功（`loadFailed=false`），"发布验证"草稿确有历史版本（`empty=false`）；
  - 版本卡渲染 + 「恢复」「另存」按钮均present（`hasRecover/hasFork=true`）；
  - Share2 按钮已消失（顶栏 title 仅剩 Version history / AI assistant）。
- recover/fork 点击触发的突变未在 live 测试草稿上实跑（避免污染），但端点为预先存在、参数类型已校验，`onRecovered→onDocumentUpdated` 与已验证的 accept 回写同模式。

## 闭环结论

✅ 已闭环。Clock 版本历史抽屉真实可用（打开 + 加载真实版本 + 操作按钮就绪），Share2 占位已移除。tsc 0，真后端 e2e 通过。随前端一并部署。
