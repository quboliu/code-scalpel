# 现状分析

## UA 原生实现

参考文件：`agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/MobileDrawer.tsx`。

UA 做法：

- `open` 为 true 时注册 `keydown` 监听，按 Escape 调用 `onClose`。
- `open` 为 true 时保存 `document.body.style.overflow`，设置为 `hidden`。
- 组件清理时恢复原始 overflow。

## 本地 Cards 现状

参考文件：`CardsMobileDashboardShell.tsx`。

当前实现：

- backdrop 点击可关闭。
- header close 按钮可关闭。
- 没有 keydown Escape 监听。
- 没有 body scroll lock。

影响：

- 小屏触控场景下，drawer 打开后页面背后可能滚动。
- 键盘用户无法用 Escape 关闭移动端 drawer。
