# 01 需求分析 — Draw V3 「我的图集」入口 + 另存为

## 文档信息

- Task ID: `202605180825-draw-diagram-sets-entry`
- 级别: A 级（功能开发 + 多文件改动）
- 创建日期: 2026-05-18

## 一、需求背景

Draw V3 重构（task 202605180029）期间，把旧三栏的「我的图集 / 项目」侧栏拆除，改为两栏 + 模板库 modal。`/diagram-sets` 全屏管理页本身仍在（grid + 引擎/标签筛选 + 详情抽屉 + 编辑/删除/重索引），但 `/draw` 页内**没有任何入口**指向它，用户无法从绘图页跳到自己的图集。

另一方面，后端 `POST /api/v1/diagrams` 接口（强制 sourceKind=user + 自动 enqueue embedding）已就绪，但前端**没有调用入口** —— 用户在 `/draw` 画完图无法保存到自己的图集。`/diagram-sets/page.tsx` 第 28 行注释明确写「创建新条目当前由「在 /draw 中另存为图集」流程承担（P5 范围；UI 暂未实装）」。

本任务把两个缺口一并补齐。

## 二、目标与非目标

### 目标

1. 在 `TopToolbar` 加「我的图集」按钮，点击跳转 `/diagram-sets`（next/link，同窗口）
2. 在 `ExportMenu` 下拉里加「另存为图集...」选项，点击弹出 `SaveAsDialog`：
   - 必填：name
   - 可填：description / tags
   - 提交 → 调 `createDiagramSet({ name, engine, source, description, tags })` → 成功 toast/提示 + 关闭 dialog
3. 在 `useDiagramSets.ts` 补 `createDiagramSet` helper（对齐后端 dto）
4. 验证：跳转可达、另存为成功后 `/diagram-sets` 列表能看到新条目

### 非目标

- 不做 sidebar dock + slide-over drawer（用户决策选 TopToolbar 简单跳转）
- 不做 thumbnail 自动生成（后端字段可选，先留空）
- 不做模板库 modal 加「我的」tab（用户决策选 TopToolbar 跳转）
- 不做版本快照、分支、协作等高级功能
- 不动 `/diagram-sets` 页本身

## 三、输入输出

- 输入：DrawShell 当前的 `engineId` + `source`；用户输入的 name / description / tags
- 输出：后端创建一行 `diagrams` 记录（sourceKind=user）+ 异步 embedding 入库

## 四、影响范围

| 范围 | 影响 |
| --- | --- |
| UI | TopToolbar 加 1 按钮；ExportMenu 加 1 菜单项 + 弹 dialog |
| 接口 | 仅前端新增 POST 调用，后端已就位 |
| 数据 | 用户每次另存为会写一行 `diagrams` + 一行 `diagram_embeddings` |
| 路由 | 不变（仅跳转 `/diagram-sets`）|
| 构建 | 应不引入新依赖；用现成 `Button` / `Input` / `Textarea` shadcn 组件 |
| 部署 | 无 |

## 五、约束条件

- POST 请求必须带 Bearer token（与 useDiagramSets 现有 helper 一致用 `authHeaders`）
- `createDiagramSet` 不应触发列表自动刷新副作用（保持 hook 职责单一）；调用方自己决定是否 `refetch()`
- 跳转**不**用 `target="_blank"`，与项目通用做法一致用 `<Link>`
- TopToolbar 已有 6 个 toolbar 按钮，新增不能挤爆，建议放在最左 menu icon 旁边而不是 toolbar 区

## 六、风险点

- **embedding 失败**：drawv3-smoke 已钉 EMBEDDING_DIMENSIONS=1024 + SiliconFlow bge-m3，应能 enqueue 成功；如果 SiliconFlow 不可达，POST 仍 201（best-effort），列表 200 但 embedding 字段缺失 → 验证时只看 POST 是否 201 + 列表是否包含新条目即可
- **重名**：后端没做 name 唯一约束，重复 name 会成功创建多条 → 不阻塞，正常业务允许
- **Dialog 状态**：弹窗未关、网络中途失败 → ExportMenu 现有 error 显示模式照搬即可
- **Tags 输入 UX**：直接 input + 逗号分隔即可，不引入 tag chip 输入器（避免 scope 扩大）

## 七、验收标准

| ID | 描述 | 证据 |
| --- | --- | --- |
| **C1** | TopToolbar 有「我的图集」按钮，aria/label 明确 | screenshot |
| **C2** | 点击按钮跳转到 `/diagram-sets`（URL 变化）| puppeteer goto 后 url check |
| **C3** | ExportMenu 展开后有「另存为图集...」选项 | screenshot |
| **C4** | 点击选项弹 dialog，含 name/description/tags 输入 | screenshot |
| **C5** | 输入 name 后提交，POST `/api/v1/diagrams` 返回 201 + body | network log / 接口冒烟 |
| **C6** | `/diagram-sets` 页 grid 中能看到新条目 | screenshot |
| **C7** | tsc 无新增错误；smoke 31/31 仍全绿 | smoke results.json |
| **C8** | 5 份文档 + commit + push | git log |
