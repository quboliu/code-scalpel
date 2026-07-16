# 05 交付

- **task-id**：202607161710-paradigm-space-parity
- **需求**：用户截图批注四问题——空间页缺筛选栏、面包屑是不可达的多余路径、实例页「选择范式」动词不通、实例⇄范式互切布局割裂。

## 改动清单

- **空间页骨架重构**（space-page.tsx）：删 hero/面包屑/副标题/统计条，改为与 codesets 页逐字节一致的 12 栅格（FilterRail col-span-3 sticky + main col-span-9 + 同构 toolbar：标题位/搜索/移动端筛选钮/排序/右侧动作）。容器与页边距交还 dashboard layout，与实例页同源。
- **属性筛选栏**（新 hook use-paradigm-space-filters.ts）：六轴——出身（系统/手创/融合，色点）、可见性（私有/公开）、绑定实例（有/未）、打磨（手工润饰/自动生成）、版本（已迭代 v2+/初版 v1）、引擎（仅图类且 ≥2 引擎）。全部带计数，节内 OR 节间 AND；搜索（标题+摘要）；排序（最近更新/绑定最多/标题）。数据一次拉全量客户端过滤，queryKey 形状保留跨页缓存互通。
- **动词纠偏**：三实例页 toggle →「提炼/Distill」（新键 paradigms.actions.distill），空间页+货架页 →「融合/Fuse」（paradigms.actions.fuse）；删 shelf.selectionMode/space.subtitle/space.statLinks。
- **测试**：新增 paradigm-space-filters.test.ts（11 用例：各节谓词/计数/AND/搜索/排序/clearAll/引擎节条件）。

## 验证结论

gate 全绿（721 测试）；部署后真实浏览器几何断言证明零割裂（左栏 x/w、标题 y 两页**逐像素相同**）；筛选点击真实收窄（86→2）；中英双语走查全过、console error 0。详见 04-verification.md。

## 分工复盘

codex 按 03-design.md 实施，红线零违例（唯一越界是 manifest.ts 一行注释术语对齐，放行）；验收期间的三处红全部是**验收脚本自身缺陷**（textContent 误报/点击撞徽章/正则不match），实现零缺陷返工。

## 回滚

纯前端单 commit，`git revert` 即回滚。
