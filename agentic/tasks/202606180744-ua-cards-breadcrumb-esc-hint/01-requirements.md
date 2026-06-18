# 01 需求分析

## 背景

Understand Anything 原生画布左上角有 breadcrumb pill。overview 时显示项目概览；进入 layer-detail 后显示 `Project › Layer (Esc back)`，并提示用户可按 `Esc` 返回。Cards 视图已有 `CardsBreadcrumb`，但目前只是 `项目概览 / layer / package`，缺少 UA 风格的返回提示和稳定测试标识。

## 目标

- 将 Cards 画布 breadcrumb 调整为 UA 风格：
  - overview：显示项目概览 pill。
  - drill-in：显示 `项目概览 › layer [› package] (按 Esc 返回)`。
- 和刚完成的键盘行为形成闭环：进入 layer/package 后，breadcrumb 明确提示 `Esc` 可返回。
- 增加稳定 `data-testid` 便于后续症状级验证。

## 非目标

- 不改导航状态机。
- 不改 graph layout、节点、边线或侧栏内容。
- 不新增路由。

## 验收标准

- overview 状态不显示 Esc 返回提示。
- 进入 layer 后显示 Esc 返回提示。
- 按 `Escape` 回 overview 后提示消失。
- 前端构建通过，真实浏览器 console errors 为 `0`。
