# 交付总结

本任务已闭环。Cards 视图不再显示假的 `Detail: Medium`，改为 UA 式 `文件 / 符号` 细节层级控制，并在桌面 Header 与移动 Drawer 中复用同一组件。

核心交付：

- 新增 `cardsDetailLevel.ts`，提供 File / Symbol preset、custom 解析和 package 详情内的有效展开文件集合。
- 默认节点类型过滤改为文件级视图：package / file 显示，symbol 默认隐藏。
- Symbol 层级进入 package 详情时，会把当前包内可渲染符号纳入同一套可见性、布局和边投影路径。
- Header 保留独立 Fit View 按钮，避免原先 `Detail: Medium` 同时承担错误语义和 fit 行为。
- 移动 Drawer 增加同样的细节层级入口。
- 增加单元测试覆盖 preset、custom 解析、symbol 层级展开和组件点击行为。

验证结论：

- 单测、类型检查、lint、生产构建均通过。
- 已部署到 3000。
- 真实桌面页面验证：package 详情 File 层级 13 个节点，Symbol 层级 21 个节点，切回 File 恢复 13 个节点，console error 为 0。
- 真实移动页面验证：Drawer 中 `细节层级` 可见，默认 File，console error 为 0。

后续继续推进 UA Cards 对标的下一项功能，不在本任务内继续扩大范围。
