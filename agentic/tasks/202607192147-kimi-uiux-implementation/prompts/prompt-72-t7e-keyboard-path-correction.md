# T7-E · P10 Map 终审修正：可完成的键盘寻路路径

你必须恢复同一 T7-E 任务，并且**只**修复下述一个终审缺口；不要开始 T7-F 或扩展其它 UI 改造。Codex 已独立复跑定向 15 测、typecheck、ESLint 与 diff-check，其他 T7-E 成果暂不改。

## 终审证据与缺口

现有实现的唯一 setPathEndpoint('a'|'b', ...) 调用在 MapLibre canvas 的右键 ContextMenu 回调内；MapSearch 只飞行/延时选中符号，寻路面板也只有文本提示。面板当前 map.path.keyboardHint 声称可用“右键或菜单键”设置端点，但 canvas 没有键盘逐要素聚焦路径，所以键盘用户不能实际完成两点寻路。

这违反本批既定验收：“键盘用户可用 MapSearch 选择目标，并用可聚焦的寻路控制完成工作流；不能虚称 Map canvas 支持逐要素键盘导航。”

## 唯一修正目标

在保持原右键菜单、三个既有 testid、Explorer 跳转、MapSearch 飞行/符号高亮、URL/API/GeoJSON/动效行为不变的前提下，补上真正可完成的键盘路径：

1. 用户从既有 MapSearch 选择**符号**结果后，必须有一个可见、可 Tab 聚焦的途径，把该符号设为“路径起点”或“路径终点”；可放在寻路面板中，清楚显示当前已从搜索选择的符号。
2. 用户应能重复“搜索符号 → 设起点/终点”，两个端点齐全后仍复用现有 setPathEndpoint / runPathNav 启动寻路，不能复制或绕开原业务逻辑。
3. 搜索命中包/文件时不应伪装为可设寻路端点；须明确只让有稳定 symbolId 的结果成为候选。
4. 修正 map.path.keyboardHint（六语）为诚实路径，例如“从搜索选择符号，再在寻路面板的可聚焦按钮设起点/终点”；删除或改掉无法证实的“菜单键可作用于 canvas”说法。
5. 新增最少、同构的 map.* key；六语 key parity 与非空继续成立。
6. 新增真实渲染测试：MapSearch 以键盘/标准按钮选中两个符号，然后在面板中以可聚焦按钮设置起点和终点，断言现有 allPaths 以正确的两个 symbol id 调用。测试不得只做静态字符串断言。
7. 若引入任何可见新的控制，所有 label/aria 文案走 map.*；保持亮色/gray 层级，不碰 MAP_Z_INDEX、MapLibre data/API 契约。

## 允许读写范围

只可读写：

1. src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx
2. src/__tests__/codesets/graph-map-uiux.test.tsx
3. messages/en.json、messages/zh.json、messages/ja.json、messages/ko.json、messages/ru.json、messages/zh-TW.json（仅本修正新增同构 map.* key）
4. agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7e-graph-map.md（追加“终审修正”章节）
5. 本 prompt（只读）

禁止：任何其他文件；所有 Git 写操作（尤其不得 checkout/reset/add/commit/push/rebase/merge）；subagent；服务/端口/浏览器/Docker/网络/部署；开始 T7-F。

## 自检与停止边界

运行且记录：

    npx vitest run src/__tests__/codesets/graph-map-uiux.test.tsx src/__tests__/codesets/map-style-symbol-core.test.ts src/__tests__/codesets/geojson-api.test.ts
    npm run typecheck
    npx eslint "src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx" src/__tests__/codesets/graph-map-uiux.test.tsx
    git diff --check
    git status --short

再校验六语 map key-set/非空。报告追加本缺口的根因、完整键盘步骤、测试证据和禁止操作遵守情况。完成后停止，等待 Codex 再审。
