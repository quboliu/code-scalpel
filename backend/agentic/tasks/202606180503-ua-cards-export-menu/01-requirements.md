# 01 需求分析

## 背景

Cards 视图正在对标 Understand Anything。UA 的 `ExportMenu` 提供 PNG、SVG、JSON 三种图谱导出；当前 Cards 只有概览 JSON、节点 CSV、边 CSV，缺少用户可直接查看或分享的当前图像导出，也缺少当前可见图状态的 JSON 导出。

## 目标

- 在 Cards ExportMenu 中补齐 UA 风格的 PNG / SVG / JSON graph export。
- 保留已有 overview JSON、nodes CSV、edges CSV，不破坏现有导出。
- 把导出数据构建逻辑从组件里抽出，提供可测试的纯函数。
- 真实页面验证导出菜单可打开，所有导出项存在，至少 JSON/SVG 可通过浏览器下载事件验证。

## 非目标

- 本切片不实现报告导出。
- 本切片不实现服务端异步导出。
- 本切片不生成像素级完全等同 UA 的 PNG 样式；先对齐能力与交互，后续可继续美化导出画布。

## 用户故事

- 作为使用 Cards 视图的用户，我希望能导出当前图为 PNG/SVG，方便分享和文档嵌入。
- 作为开发者，我希望能导出当前可见 graph JSON，便于复现和调试。
- 作为维护者，我希望 CSV/JSON/SVG 构建逻辑能被单测覆盖，而不是藏在按钮回调里。

## 输入输出

- 输入：`CardsGraphModel`、React Flow 当前 nodes/edges/viewport。
- 输出：
  - `code-scalpel-cards-graph.png`
  - `code-scalpel-cards-graph.svg`
  - `code-scalpel-cards-graph.json`
  - 既有 overview/nodes/edges 文件

## 影响范围

- `CardsExportMenu`
- Cards export lib
- Cards locale
- ExportMenu 相关测试
- UA parity matrix

## 约束

- 不改变 Export 按钮位置。
- 不改变 command registry 中 export action 的行为。
- 导出逻辑必须在浏览器端运行，不引入新后端依赖。
- 文件内容要避免直接导出不可序列化 React 对象。

## 风险

- PNG 导出依赖浏览器 Canvas，若 SVG 图片渲染失败需要给出明确错误。
- React Flow node 尺寸可能还未测量完成，导出要有合理默认尺寸。
- JSON 导出如果包含过多 UI 函数或循环引用会失败，因此要先做结构化 sanitize。

## 验收

- ExportMenu 展示 PNG、SVG、当前视图 JSON、概览 JSON、节点 CSV、边 CSV。
- SVG 构建能包含节点、边、标题文本。
- 当前视图 JSON 包含 nodes、edges、viewport 和 stats。
- 单测覆盖导出 payload/SVG/CSV。
- 3000 真实页面可打开导出菜单并触发 SVG/JSON 下载，console error 为 0。
