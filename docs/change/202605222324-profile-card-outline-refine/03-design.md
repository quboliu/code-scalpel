# 方案设计

## 文档信息

- Task ID: `202605222324-profile-card-outline-refine`
- 日期: 2026-05-22

## 候选方案对比

| 方案 | 内容 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 保留整体重设计，只微调 Outline | 改上一轮新阅读器的 Outline | 改动少 | 不满足用户“回退到修改之前”的明确要求 | 不采用 |
| B. `git revert` 上一轮提交，再只改旧版 Outline | 回到旧结构，最小化修正 active 样式 | 符合用户要求，风险小，改动聚焦 | 需要重新部署验证 | 采用 |
| C. 手工逐文件恢复旧版 | 不生成 revert commit | 可控 | 容易漏文件，审计不如 revert 清晰 | 不采用 |

## 最终方案

采用方案 B：

1. 执行 `git revert --no-edit 57b25df`，回退上一轮整体重设计。
2. 在回退后的旧版 `ProfileCardReader` 中，只修改 Outline item 的 className。
3. active 项改为：
   - 去掉 `border-l-2`、`border-primary` 和 `border-transparent`；
   - 使用浅背景 `bg-background`；
   - 使用细 `ring-1 ring-border/70` 表示选中；
   - 使用 `font-medium text-foreground` 增强文字识别；
   - 保留 hover 背景和文本色变化。
4. 不调整正文、header、Card、空态和生成按钮。

## 变更点清单

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
  - 回退旧版结构。
  - 微调 Outline active/hover 样式。
- 删除上一轮整体重设计新增文件：
  - `web/app/src/app/(dashboard)/codesets/[id]/profile-card-reader.tsx`
  - `web/app/src/__tests__/components/profile-card-reader.test.ts`
  - 上一轮任务文档目录。
- `web/app/src/app/globals.css`
  - 回退上一轮 `.profile-card-prose` 局部样式。
- 新增本任务变更文档。

## 接口、配置与数据变更

- 无 API 变更。
- 无数据库变更。
- 无配置变更。
- 无新增依赖。

## 兼容性影响

- Profile Card 的整体 UI 回到上一轮修改前。
- Outline active 样式变化较小，不影响交互行为。
- 共享 `MarkdownView` 不变。

## 回滚方案

如本次 Outline 微调不符合预期，可回滚本次 commit，恢复到上一轮重设计状态；如果只想撤销 Outline 微调，可仅还原 `page.tsx` 中 Outline item className。

## 验证方案

1. 执行 `git diff --check`。
2. 执行前端构建 `npm run build`。
3. 重建部署 Docker frontend 到 3000。
4. 使用浏览器自动化打开目标页面，确认：
   - 页面可访问；
   - Profile Card 已回到旧版 Card 结构；
   - Outline active 项无黄色左边框；
   - active 项仍可识别；
   - Console 无错误。
