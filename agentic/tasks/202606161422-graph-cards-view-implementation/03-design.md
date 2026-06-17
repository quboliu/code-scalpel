# 03 方案设计

## 文档信息

- Task ID: 202606161422-graph-cards-view-implementation
- 需求标题: 实现 UA 风格 cards graph 视图首条可演示切片
- 日期: 2026-06-16
- 负责人: Codex

## 1. 设计目标

- 以最小可演示切片实现正式 `view=cards`。
- 新增 cards 专用 adapter / projection / renderer。
- 保持 cards 与 map 共用 graph 事实源。
- 不破坏现有 map 与隐藏 engine 逃生口。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接把 `_v2` 挂到 `view=cards` | 快 | `_v2` 语义和 PRD 不一致，且已有 `view=layer` 冲突 | 否 |
| B | 新增 cards 视图壳，复用 API，自建轻量 adapter/projection | 范围可控，符合 ADR | 首版功能较少 | 是 |
| C | 一次性实现完整 Issue #47 | 完整 | 风险高、验证慢 | 否 |

## 3. 最终方案

新增 `cards` 视图目录，包含：

- `CardsGraphPage`: 负责取数、空状态、错误态、组装视图。
- `cardsModel`: 纯函数，把 MapLibre GeoJSON 转成 Package Island / File Card 初版 view model，并保存 geometry-derived anchor / bbox。
- `cardsProjection`: 纯函数，基于 GeoJSON 几何 anchor 和确定性碰撞松弛生成 card 坐标和 island bounds。
- `CardsGraphView`: 渲染 package island、file cards、基础边和选中态。

首版 Package Island 按 GeoJSON `packageId` 聚合；`district` 提供 `islandCount` 和 `spread`，`building` 提供 File Card，`symbol` 与 `relEdge` 提供符号数量、LOC 和主导关系摘要。无包归属文件进入 `Loose Files`，不伪造成 `unknown package`。后续切片再接完整 Relationship Neighborhood 与 In-Card Reveal。

追加修正：

- `cardsModel` 从 `district` / `building` geometry 计算 anchor 与 bbox。
- `cardsProjection` 先把 GeoJSON 坐标归一化到屏幕空间，再按文件 anchor 放置 File Card；同 package 内做确定性碰撞松弛，保留 anchor pull，避免卡片重叠但不退化成顺序网格。
- Package Island 由该 package 的 file card bounds 与 district bbox 合并得到，保留包岛尺度和相对位置；Loose Files 使用单独兜底区域。
- `CardsGraphView` 在 viewport 上处理 `wheel` 事件，支持鼠标滚轮和触控板，以指针位置对应的世界坐标为缩放锚，更新 zoom 后同步 `scrollLeft` / `scrollTop`。
- 暂时移除右侧 `InfoPanel`，主画布占满横向空间；详情信息等布局稳定后再恢复。
- package island 改为轻量虚线边界 + 小标签，降低重叠包 bbox 对视觉判断的干扰。
- 默认进入可读缩放而不是全图极小 fit；保留 Fit view 按钮用于看全局，同时支持拖拽平移。
- 最终修正为 package-first 两级投影：先把 package 作为一级容器用预计算 package anchor 排布，并执行最终无回拉碰撞 settle；再在每个 package 容器内部按文件重要度从中心向外用确定性黄金角散点布局，辅以 geometry angle 和局部碰撞松弛。package 容器尺寸来自其内部文件卡片边界，不再直接使用分散 package bbox 做视觉容器尺寸。
- Package Island 视觉改为明确容器：2px 彩色边框、顶部浅色标题带和轻底色；它在 cards 视图中承担归属分组，不再只是原地图色块的弱提示。
- GeoJSON 请求失败时读取后端 JSON/text 错误体，封装为 `MapGeoJSONRequestError(status, message)`；`CardsGraphPage` 只在 `MapNotReadyError` 时显示 `Cards Graph is not ready`，其余请求失败显示 `Cards Graph cannot load` 并暴露后端原因。
- cards viewport 缩放改为高精度 camera engine：`zoom/scrollLeft/scrollTop` 保存在 ref 中，wheel 事件只更新目标 camera 并用 `requestAnimationFrame` 合批写入 DOM；缩放层通过 `translateZ(0) scale(...)` 更新，scroll extent 由 sizer DOM 节点同步更新；React state 不再参与每个 wheel tick，toolbar 百分比仅作为派生显示。
- wheel delta 按 `deltaMode` 归一化，保留原始小数增量；只在按钮和显示层使用百分比，业务 zoom 不再经过 `roundZoom`。

## 4. 实施切片

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 顶层 `view=cards` dispatcher | AFK | — | 1,2 | URL 访问验证 |
| S-2 | CardsGraphPage 取数与状态 | AFK | S-1 | 1,3 | mock/真实接口渲染非空 |
| S-3 | Cards model/projection 纯函数 | AFK | S-2 | 3,4,5 | 单测或 fixture 对账 |
| S-4 | Cards renderer 首屏 | AFK | S-3 | 3,4 | 前端截图/DOM 验证 |
| S-5 | 基础验证与提交 | AFK | S-4 | 1-5 | build/test/冒烟 |
| S-6 | wheel/触控板缩放 | AFK | S-4 | 6 | Puppeteer wheel 前后 zoom 变化 |
| S-7 | geometry-based cards projection | AFK | S-3 | 7 | 单测验证 anchor 来源与非网格分布 |
| S-8 | 临时移除信息栏并优化画布交互 | AFK | S-4 | 8 | DOM 验证无右栏，截图验证全宽画布 |
| S-9 | package-first cards projection | AFK | S-7 | 9 | 单测和 Puppeteer 验证 File Card 在所属容器内、Package 容器无重叠 |
| S-10 | GeoJSON 错误详情展示 | AFK | S-2 | 10 | 单测 400 JSON body + Puppeteer 非法 id 错误面板 |
| S-11 | 高精度触控板缩放引擎 | AFK | S-8 | 11 | Puppeteer 小 delta wheel 验证 `28%` 后可连续变化 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 前端路由 | `view=map|cards` | 正式 view 参数 |
| 前端数据 | cards model | 从 MapLibre GeoJSON facts 生成 view model |
| 前端布局 | cards projection | 确定性 UI 投影 |
| 前端 UI | cards renderer | Package Island + File Card |
| 测试 | model/projection/route | 保障稳定性 |
| 前端交互 | viewport wheel zoom | 支持鼠标滚轮和触控板缩放 |
| 前端交互 | viewport drag pan | 支持大画布拖拽平移 |
| 前端 UI | 去除临时 InfoPanel | 布局稳定前不占据右侧空间 |
| 前端布局 | package-first projection | package 作为一级容器无重叠排布，文件在容器内中心向外散点 |
| 前端 UI | 明确 Package Island 容器 | 2px 彩色边框、标题带、低透明底色 |
| 前端错误处理 | `MapGeoJSONRequestError` | 读取并展示后端错误体，区分 not ready 与 cannot load |
| 前端交互 | high precision viewport camera | ref + rAF 合批更新 zoom/scroll，不在 wheel 路径里触发 cards DOM 重渲染 |

## 6. 接口 / 数据结构 / 配置变更

- 本切片不新增后端接口。
- 前端新增 cards view model 类型。
- 如 GeoJSON file 缺包信息，无归属进入 Loose Files。

## 7. 兼容性影响

- 缺省 map 不变。
- `view=map` 指向 map。
- `view=cards` 新增。
- `engine=rf/g6` 暂保留。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| cards model 基于 GeoJSON 信息不足 | 首版 island 粗糙 | 使用 Loose Files，不伪造 package；保留后续接 Relationship Neighborhood 的接口形状 | UI 文案与数据字段 |
| 投影重叠 | 卡片不可读 | geometry anchor + 碰撞松弛 + padding bounds | Playwright 截图 |
| 构建失败 | 无法交付 | 小步实现并及时跑检查 | typecheck/build |
| wheel 缩放影响页面滚动 | 视口体验混乱 | 仅在 cards viewport 内 preventDefault，并保持滚动锚点 | Puppeteer wheel 冒烟 |
| 信息栏过早出现影响布局判断 | 页面主次不清 | 暂时移除右栏，后续布局稳定后再恢复 | DOM 与截图 |
| package bbox 背景干扰布局判断 | 视觉噪音大 | 降低 fill alpha，改轻量虚线边界 | 截图 |
| package 容器直接继承分散 bbox 后互相覆盖 | 文件归属不可读 | 使用 package-first 两级布局，容器尺寸由内部 cards 决定，最终 settle 禁止容器重叠 | DOM 几何重叠统计 |
| 400 被误报成 not ready | 用户无法判断 URL/projectId 错误 | 读取后端错误体并按错误类型切标题 | 单测 + 真实页面非法 id 验证 |
| 直接 DOM camera 绕过 React state | React 状态与 DOM 显示不同步 | camera ref 作为缩放真源；百分比 badge 和初始 render 都从 ref 派生 | 真实页面 zoom badge + transform 验证 |

## 9. 回滚方案

- 移除或隐藏 `view=cards` 分支即可。
- MapLibre 默认入口不受影响。

## 10. 验证方案

- 前端 lint/typecheck/build 取可用命令执行。
- model/projection 添加聚焦测试或至少用 fixture 运行。
- 启动前端服务后用真实页面验证 `view=cards` 非空、无 console error、默认 File Card 不显示完整代码。
- Puppeteer 模拟 wheel 事件，断言缩放百分比变化。
- model/projection 单测断言 File Card 使用 geometry anchor，输出非规则网格。
- Puppeteer DOM 断言右侧 Context 栏不存在，主 viewport 宽度接近页面宽度。
- Puppeteer DOM 断言 package 容器总数正确、抽样或全量容器重叠为 0，且容器样式具备 2px 边框和标题带背景。
- 单测断言每个 projected file 均落入所属 projected package，package 容器之间不重叠。
- 单测断言 400 JSON 错误体会进入 `fetchMapGeoJSON` 错误信息；Puppeteer 断言非法 id 错误面板包含 `Invalid project ID` 和 UUID 提示。
- Puppeteer 断言 80 次 `deltaY=-1` 后 cards zoom 百分比变化，且大 delta、拖拽平移、合法 cards 页面仍无 console error。

## 11. 设计结论

- 可实施。
- 本任务做首条可演示切片，不一次性完成完整 Issue #47。
