# 需求分析：扩大边距上限 + 默认值改 100px

## 文档信息

- Task ID: 202605242335-space-padding-range-and-default
- 日期: 2026-05-24
- 等级: S 级（2 行常量调整 + 1 行 storage 校验范围）

## 背景

前次任务（`202605242300-space-editor-padding-control`）落地了用户可调 padding，范围 0-80px、默认 12px。用户实测反馈两点：

1. 拉到 80px 仍嫌"页边距太小" —— 上限不够
2. 默认值 12px 太紧凑 —— 希望默认 100px

## 目标

- `EditorPaddingControl` 上限 80 → **300**（单侧最大 300px，1440 屏可用宽度仍剩 ~840px 阅读）
- step 2 → **4**（更顺滑，少抖动）
- `EDITOR_PADDING_X_DEFAULT` 12 → **100**
- `SpaceShell` 中 localStorage 读取的范围校验同步改为 0-300

## 非目标

- 不改 UI 排版（slider 宽度 / popover 大小够用）
- 不动其他文件（Live/Read 统一在前轮已搞定）
- 不强制覆盖已有用户的 localStorage 值（尊重已设偏好；只有 storage 里没值的新用户 / 第一次访问的用户拿 100）

## 影响范围

- `EditorPaddingControl.tsx`：默认 max + step 常量
- `SpaceShell.tsx`：`EDITOR_PADDING_X_DEFAULT` 常量 + 范围校验上限

## 验收标准

1. 浏览器进入 markdown 文件、清空 localStorage 后刷新 → toolbar 显示"边距 100px"
2. 编辑器内容默认有 100px 单侧 padding
3. 拖滑块能拖到 300px
4. 拖到 300px 后 reload，仍保留
