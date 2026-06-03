# 01 需求分析

task: 202606022100-bucket-explorer-collapse
级别: S（前端 UX 小改，2 文件）

## 背景
Workbench 左侧 My Bucket（我的草稿盘）Explorer 侧栏占空间。原有折叠只是 6px 细条把手、太隐蔽，且折叠状态不持久（刷新即丢）。用户要求：My Bucket 要能明确折叠/收起，省空间。

## 目标
- 折叠/收起做成像样、可发现的交互。
- 收起后把空间还给主区。
- 折叠状态持久（跨页面/刷新保持）。

## 非目标
- 不改 Explorer 列表数据逻辑、不改右侧欢迎页。

## 用户故事
- 我点 Explorer 头部「收起」按钮 → 侧栏缩成窄轨（仅展开按钮 + 竖排标题），主区变宽。
- 刷新或切到 Draw/Doc 子页后，侧栏保持我上次的折叠状态。
- 窄轨上点展开按钮 → 侧栏恢复 260px。

## 影响范围
- `web/app/src/app/(dashboard)/workbench/layout.tsx`
- `web/app/src/components/workbench/BucketExplorer.tsx`

## 约束 / 风险
- 极低。纯前端状态 + localStorage；SSR 注水默认展开、挂载后读 localStorage 避免不一致。

## 验收
- 展开 ~260px / 收起 ~44px；localStorage `workbench.bucket.collapsed` 写入；刷新保持；展开恢复；tsc + puppeteer 0 console error。
