# 方案设计

## 候选方案

### 方案 A：在 `FilesPanel` 内派生 active / search 状态

- `CardsSidebar` 只新增 `activeSelection={selection}` 传参。
- `FilesPanel` 内根据 selection 派生 active file path。
- 构建完整树后按 query 过滤，保留命中文件的祖先目录。
- active file 变化时把父目录合并进 `expanded`。

优点：改动范围小，符合现有组件边界，不影响模型或 Knowledge 逻辑。  
缺点：helper 留在组件文件内，后续复用需再抽出。

### 方案 B：在 `cardsModel` 中预计算文件树索引

优点：多组件可复用。  
缺点：会扩大模型层职责，并可能影响现有模型测试和所有 Cards 消费方。

## 最终方案

采用方案 A。文件浏览器行为属于视图状态，直接在 `CardsFilesPanel.tsx` 中实现 helper 与 UI，`CardsSidebar.tsx` 只传入当前 selection。

## 实施切片

1. 文件 active 派生
   - 新增 `activeSelection` prop。
   - file selection 使用 `selection.file.id`；symbol selection 使用 `selection.file?.id`。
   - 统一经过现有 `normalizeFileTreePath`，与树节点 path 对齐。
2. 自动展开
   - active path 变化时计算祖先目录。
   - 将祖先目录合并进 `expanded`，不清除用户已展开目录。
3. 搜索过滤
   - 新增 search input 与 query state。
   - query 标准化为小写，匹配 file name 或 normalized path。
   - folder 仅在包含命中文件或子目录命中时保留。
   - 搜索时显示匹配树；无结果显示稳定文案。
4. 点击 reveal
   - 文件行仍单击 reveal、双击打开源码。
   - 过滤后文件行沿用同一事件路径。
5. 测试
   - 新增 Cards 文件浏览器测试，覆盖 active file 派生、高亮、自动展开、搜索过滤、点击 reveal。

## 变更点

- `CardsFilesPanel.tsx`
  - 新增 active selection prop、search input、过滤 helper、active 样式状态与测试 id。
- `CardsSidebar.tsx`
  - 向 `FilesPanel` 传入 `selection`。
- `locales.ts`
  - 新增文件搜索 placeholder、计数、清除、无结果等文案。
- `cards.module.css`
  - 新增文件搜索输入、active 文件行、搜索结果状态样式。
- `web/app/src/__tests__/codesets/`
  - 新增聚焦组件测试。

## 接口 / 数据结构变更

- 前端组件 prop 小幅扩展：`FilesPanel` 新增 `activeSelection: CardsSelection | null`。
- 无后端接口、数据库、公共 API 变更。

## 兼容性

- `activeSelection` 为 null 时行为回到普通文件树。
- 空文件模型仍显示现有空态。
- 搜索 query 为空时展示完整树。

## 回滚方案

若文件浏览器出现回归，可回滚本次 commit；变更只影响前端 Cards 文件面板和测试，不涉及持久化数据或服务端协议。

## 验证方案

- 运行聚焦 Vitest：`npm run test -- src/__tests__/codesets/ua-cards-files-panel.test.tsx`。
- 时间允许时运行相关 Cards 前端测试，至少覆盖文件面板与侧栏行为附近的测试。
