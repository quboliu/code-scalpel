# 03 方案设计

## 候选方案

### 方案 A：只在 Header 增加更多按钮

实现简单，但会让顶部工具栏继续膨胀，和 UA 式集中操作入口的方向相反。

### 方案 B：新增 CardsCommandPalette 组件

新增独立 overlay 组件，由 `CardsGraphView` 持有 open 状态与命令列表。命令执行时复用现有动作，不复制业务逻辑。

### 方案 C：重写 Header 与所有菜单

可以进一步统一交互，但风险和范围过大，不适合作为一个可部署迭代。

## 最终方案

采用方案 B。

## 实施切片

1. 在 `CardsGraphView` 增加 `commandPaletteOpen` 状态，组装命令列表。
2. 新增 `CardsCommandPalette` 组件，负责搜索、展示、执行和关闭。
3. Header 增加命令面板按钮。
4. 快捷键 hook 增加 `Cmd/Ctrl+K` 打开命令面板，`/` 打开搜索；输入目标中不触发。
5. 补充中英文文案和帮助面板快捷键说明。
6. 补 CSS，确保深色、浅色、对比增强主题可读。
7. 构建、部署、真实浏览器验证。

## 命令集合

- 打开搜索
- 打开筛选
- 打开路径
- 打开导出
- 适应视图
- 返回项目概览
- 打开帮助
- 切换中文 / English
- 切换深色 / 浅色 / 对比增强

## 兼容性

- 不改变 URL、API、数据结构。
- 保留现有 Header 入口。
- 命令面板只在 Cards 视图加载。

## 回滚

回滚本任务 commit 即可，数据和后端不受影响。

## 验证方案

- `git diff --check`
- Cards 相关前端测试
- Next build
- Docker 重新构建并部署 frontend 到 3000
- Puppeteer 验证：
  - `Cmd/Ctrl+K` 打开命令面板；
  - 输入过滤；
  - 执行帮助、语言、主题、搜索、适应视图；
  - `Esc` 关闭；
  - `view=map` 仍无 console error。
