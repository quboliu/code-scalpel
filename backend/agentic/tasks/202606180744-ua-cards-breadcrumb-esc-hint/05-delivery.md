# 05 交付总结

本任务已完成并部署到 `3000`。Cards 画布左上角 breadcrumb 已向 Understand Anything 原生实现靠齐：overview 状态显示项目概览 pill；进入 layer/package 后显示 `项目概览 › 当前层级 (按 Esc 返回)`，并提供稳定测试标识。

实现只触及展示层：`CardsBreadcrumb` 根据 `activeLayer` / `activePackage` 渲染当前路径和 Esc hint，样式沿用 Cards 现有 UA palette，locale 增加中英文 `escBackHint`。导航状态、布局、节点和边线均未改动。

验证结果：前端生产构建、Docker frontend 重建部署、`3000` HTTP 访问、真实 Chromium breadcrumb 冒烟均通过。浏览器验证确认 overview 无 hint、drill-in 有 hint、按 `Escape` 返回 overview 后 hint 消失，Console errors 为 `0`。
