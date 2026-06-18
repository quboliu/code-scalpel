# Cards 移动端 Drawer 运行时行为对标需求

## 背景

UA 原生 `MobileDrawer` 在打开时会监听 Escape 关闭，并锁定 `document.body` 滚动，避免页面背后漂移。当前 Cards 移动端 drawer 已有视觉结构，但缺少这两个运行时行为。

## 目标

- drawer 打开时按 Escape 能关闭。
- drawer 打开时锁定 body scroll，关闭后恢复原始 overflow。
- 保持现有 drawer 视觉和按钮交互不变。

## 非目标

- 不重做 drawer 控件分组。
- 不改变桌面端。
- 不改变底部导航。

## 验收标准

- 移动端打开 drawer 后 `document.body.style.overflow` 为 `hidden`。
- 按 Escape 后 drawer 关闭，body overflow 恢复。
- 构建、部署和浏览器验证通过。
