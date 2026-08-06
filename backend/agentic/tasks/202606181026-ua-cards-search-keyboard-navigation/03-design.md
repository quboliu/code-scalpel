# 方案设计

## 候选方案

### 方案 A：只监听 input 的 keydown

在 `CardsSearchBar` 内部维护 `activeIndex`，input 收到上下键和 Enter 时处理。

优点：实现简单、边界清晰、不会影响全局快捷键。

缺点：当焦点不在 input 时不处理结果键盘导航。

### 方案 B：注册 document 级 keydown

只要 dropdown 打开，就捕捉上下键和 Enter。

优点：更宽松。

缺点：容易和 ReactFlow、全局快捷键、modal 产生冲突。

## 最终方案

采用方案 A。

## 设计细节

- `activeIndex` 初始为 `0`。
- 当 `query` 或 `results.length` 变化时：
  - 如果没有结果，重置为 `-1`。
  - 如果有结果但当前索引越界，夹到 `[0, results.length - 1]`。
- `ArrowDown`：
  - `preventDefault`
  - 打开 dropdown
  - 结果内循环到下一条。
- `ArrowUp`：
  - `preventDefault`
  - 打开 dropdown
  - 结果内循环到上一条。
- `Enter`：
  - dropdown 打开且有 active result 时，`preventDefault` 后 reveal。
- `Escape`：
  - dropdown 打开时 `preventDefault` + `stopPropagation`，只关闭 dropdown。
  - dropdown 未打开时不拦截，让外层既有快捷键继续工作。
- 鼠标 hover：
  - `onMouseEnter` 同步 `activeIndex`。
- 可访问性：
  - input 增加 `aria-expanded`、`aria-controls`、`aria-activedescendant`、`role=combobox`。
  - dropdown 增加 `role=listbox`。
  - result button 增加 `role=option`、`aria-selected`、稳定 id。

## 回滚方案

回滚本任务 commit 即可恢复鼠标点击搜索结果的原始行为。

## 验证方案

- 新增组件测试，覆盖键盘与鼠标交互。
- 运行 Cards 相关测试。
- 运行 `npx tsc --noEmit`。
- 运行 `npm run build`。
- 部署 frontend 到 3000。
- 真实浏览器验证 `/` 聚焦、输入、上下键、Enter、Escape、console error。
