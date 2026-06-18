# 01 需求分析

## 背景

Cards 视图正在对标 Understand Anything。UA 原生有一套统一的 keyboard shortcut 体系，除 `?`、`/`、`Escape` 外，还支持 tour 左右切换、diff/filter/export/path 工具快捷键，以及 `Escape` 从 drill-in 层级返回。

当前 Cards 视图只覆盖了部分快捷键，且 `Escape` 只能关闭面板或清除选中，不能在无选中时从 package/layer drill-in 层级返回上一层。

## 目标

- 对齐 UA 原生快捷键集合：
  - `Shift + ?` 打开帮助。
  - `/` 聚焦搜索。
  - `Escape` 按优先级关闭面板、收起代码、清除选中、返回上一层。
  - `ArrowRight` / `ArrowLeft` 控制 active tour。
  - `d` 切换 diff。
  - `f` 切换 filter。
  - `e` 切换 export。
  - `p` 打开 path finder。
- 让快捷键行为走统一注册表，帮助面板显示真实可用快捷键。
- 不影响文本输入：除 `Escape` 外，输入框、textarea、select、contentEditable 中不触发全局快捷键。

## 非目标

- 不重做 command palette。
- 不改 Cards 图布局、节点数据或边线逻辑。
- 不引入浏览器外的全局快捷键。

## 用户故事

- 作为 Cards 用户，我能像 UA 一样用键盘快速打开帮助、搜索和工具面板。
- 作为正在 drill-in 的用户，我按 `Escape` 能逐步退出选中/面板/层级，而不是困在当前层。
- 作为正在输入搜索词的用户，我输入普通字符不会误触发图谱快捷键。

## 验收标准

- 单测覆盖 shortcut 匹配、`Shift + ?`、字母快捷键和文本输入保护。
- 真实浏览器验证：
  - `f` 打开 filter。
  - `p` 打开 path finder。
  - `Escape` 关闭 path finder。
  - 进入 layer 后，`Escape` 返回项目概览。
  - Console errors 为 `0`。
