# 交付总结

- Task ID: 202605242355-profile-card-share-padding

## 改了什么

1. 新建 `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-stored-padding.ts` —— read-only hook，mount 读 `space.editor.padding-x` localStorage + 监听 `storage` event 跨 tab 同步
2. `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`：
   - `PROFILE_PROSE_CLASS` 加 `things-fullwidth`
   - `ProfileCardReader` 用 hook 拿 paddingX
   - 两处 `<MarkdownView>` 加 `bodyStyle={{ paddingInline: \`${paddingX}px\` }}`
   - 外层容器 `p-5` → `py-5`（保留垂直、把水平交给 inline padding）

## 验证

待 puppeteer 烟测确认（与 line-height 任务一起跑）：

- 默认 localStorage 没值时 Profile Card markdown 单侧 padding = 160px
- Space 改到 200 后切到 Profile Card 重新 mount → 也是 200px

## 已知限制

- 同 tab 内"先开 Profile Card、再打开 Space tab 改值、不刷新本 tab"的场景：本 tab 收 storage event（跨 tab）同步；同 tab 切回是 mount 重读
