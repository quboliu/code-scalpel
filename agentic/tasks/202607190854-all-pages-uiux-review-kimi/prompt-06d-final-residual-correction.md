# 批次四放行前残余纠偏：四处精确修正

继续同一 Kimi K3 session，只编辑：

`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`

不得改其他文件，不调用子 agent，不启动服务/测试、不碰 `:3000`。Codex 已独立复算 P31—P41，数量和上一轮九组主修正通过，但以下残留未通过；只做精确修正，不开始 D1—D5。

1. **P32 测试仍残留双方案**：实施表 #9 仍写“local 条目删除有确认/undo”。改为唯一方案的精确测试：删除出现 8 秒 undo toast；undo 原子恢复 entry/defaults/bindings；超时后三处保持清理。P32 全节不得再把确认与 undo 并列。
2. **P37 时间源仍矛盾**：实施 #1 已定为后端 `data.generated_at`，但实施 #4 陈旧条仍写 `dataUpdatedAt`。P37 的正常时间戳和 background error 陈旧条统一只引用最近成功响应的 `data.generated_at`；P37 全节 `dataUpdatedAt` 零命中。不要改 P41 的 `dataUpdatedAt`，那是另一页且不在本项范围。
3. **P40 重复问题**：UI 问题中已经用第一条完整解释 InfoCard 硬套 AssetCard 的三个副作用，后面又重复一条“InfoCard 复用 AssetCard…详情角标噪音”。删除后面的重复条，保留完整第一条及 `<dl><dt><dd>` 定案。
4. **P31/P32 实施顺序漏项**：
   - P31 顺序明确覆盖共享 Pill #8 与测试 #9，写为 `#1→#2→#8→#3→#4→#5→#6→#7→#9`。
   - P32 顺序把数据诚实 #8 放在最前，并覆盖测试 #9；写为 `#8→#1→#2→#4→#3→#5→#6→#9`，#7 后端请求标为独立排期。

完成后只汇报这四项、以下扫描计数与 `git status --porcelain`：

- 在 P32 节扫描 `确认/undo|确认或 undo` 为 0；
- 在 P37 节扫描 `dataUpdatedAt` 为 0；
- 在 P40 节扫描精确句 `InfoCard 复用 \`AssetCard\` 但` 为 0；
- P31/P32 顺序串各精确命中 1。
