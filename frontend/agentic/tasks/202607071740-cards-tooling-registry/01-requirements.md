# Cards Theme / Keyboard / Export / Diff 重构需求

## 背景

评审顺序第二项要求继续收敛 Cards 前端横切工具：主题、快捷键、导出、差异模式。当前这些能力都可用，但部分规则散在 hook 或 UI 组件里，不利于后续扩展和测试。

## 范围

- 只改正式前端 Cards 模块。
- 不新增后端接口。
- 不改变现有 UI 行为和快捷键语义。
- 不触碰正式前端 `:3000` 服务。

## 验收

- 主题 preset / storage 解析从组件 hook 迁到纯模块。
- 快捷键匹配增加纯 resolver，hook 只做副作用调度。
- 导出菜单 item 渲染从重复按钮收敛到定义表。
- diff toggle 的启用 / active / legend 状态用纯 builder 表达。
- 现有 theme、keyboard、export、diff 相关测试继续通过，并补足新增纯模块断言。

