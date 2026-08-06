# 需求分析 —— Workbench MyBucket 侧栏在 doc / draw 下布局一致性修复

## 背景

`/workbench` 下所有子页（欢迎页 / draw / doc / code）共用 `web/app/src/app/(dashboard)/workbench/layout.tsx` 的左侧 MyBucket Explorer 侧栏（展开态固定 260px，组件 `BucketExplorer.tsx`）。用户反馈：MyBucket 在 doc 和 draw 模块下的布局 / 高度 / 位置不一致，在图（draw）与文（doc）之间切换时有割裂感。

## 目标

- 让 doc 子页在共享 layout 下的 MyBucket 表现与 draw 一致：高度一致、x 位置一致、无横向溢出、doc ↔ draw 切换无跳位。
- canonical（基准）是 draw 的做法（全宽、撑满视口、IDE 风格）。

## 非目标

- 不改 draw 的现有行为（draw 是基准、当前正常）。
- 不改 MyBucket 共享件本身（`BucketExplorer.tsx`）与 `workbench/layout.tsx`（另一 agent 领域）。
- 不动欢迎页 / code 子页的现有滚动 / 居中风格。

## 用户故事

作为创作者，我在 `/workbench/doc` 写文档、切到 `/workbench/draw` 画图，再切回来，期望左侧 MyBucket 文件树的位置与高度纹丝不动，没有"跳一下 / 缩一截 / 右移一块"的割裂感。

## 输入输出

- 输入：当前 `/workbench/doc` 与 `/workbench/draw` 的实测布局差异。
- 输出：doc 与 draw 下 MyBucket 的 bounding box（宽 / 高 / x / y）对齐。

## 影响范围

- `web/app/src/components/layout/immersive-mode.tsx`（dashboard 全宽路径判定）
- `web/app/src/components/doc-workbench/DocWorkbenchShell.tsx`（外壳填充策略）
- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`（loading / empty 态填充策略）

## 约束

- 绝不动 live docker stack。
- 本机 web/app 无 node_modules，无法本地 tsc / build；只保证 TS / JSX + Tailwind 正确性。
- 只读 puppeteer 量现状差异；fix 后验证由主 agent 构建后做。

## 风险

- 把 doc 纳入"全宽 immersive main"后，doc 主区从 `max-w-[1440px]` 居中变为全宽——属预期对齐，不算退化。
- 误把整个 `workbench` 段纳入会改到欢迎页（依赖默认 main 的居中 + overflow-auto 滚动），故只精准纳入 `doc` 段。

## 验收

- doc 与 draw 下 MyBucket 的 x / 高度差归零（容差受 navbar 高度计算影响在 ±2px 内）。
- doc 无横向溢出；doc ↔ draw 切换 MyBucket 不跳位。
- doc 功能（编辑器、AI rail、发布、文档切换、版本抽屉）不退化。
