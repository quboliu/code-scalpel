# 最后 10 组残留定点清零

继续同一 Kimi K3 session，只编辑：

`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`

不得改任何产品代码或其他文件。Codex 独立审计发现以下残留；请逐条同步分析、表格、验收、摘要/依赖，改完再扫描。

1. 执行摘要第 8 点不能写“前端 v1 均不阻塞”。改成：13 项均登记且可先做不依赖部分；B1 明确阻塞 P30 阶段 3，但阶段 1 不阻塞。
2. P05 实施表 #2 固定依赖已经定案的新 `src/components/hf/ErrorState.tsx`；删除“若跨页复用”“见跨页章节占位”。P05 a11y 搜索固定 `aria-label`；状态文字固定 `text-xs text-gray-600`，删除两处分叉措辞。
3. P07 移动端全章固定**内联 disclosure**：实施表 #5 删除“若后续需要抽屉”；验收 #3 改为两颗按钮控制对应内联区块，断言 `aria-expanded/aria-controls`、收起后焦点留在触发按钮；不得要求 drawer/ESC。
4. P08 #4 与 P13 #7 的依赖列删除“见跨页章节占位”：P08 直接依赖 §6.3/T7 canonical `hf/CodeBlock`；P13 直接依赖已定案的 `--topbar-h` 跨页 token。不得再出现把已完成章节称为占位的语句。
5. P14 移动蓝图固定 `ui/Tabs` 在 Source/Preview 间切换，与实施表 #7、验收 #5 一致；删除“上下堆叠或 tab，tab 更优”。
6. P11 disabled 原因固定使用可见说明节点 + `aria-describedby`，不用原生 `title`；分析、实施表 #7、验收同步。`CodeBlock` 固定用仓库已有 `prism-react-renderer` 做 JSON syntax highlight（`language="json"`），删除“若 CodeBlock 带”。
7. P33 两个 queryKey 本轮明确保持分离，因为 overview 与管理页 view model/缓存失效责任不同；删除“可统一、非必修”。
8. §6.7 B8 的前端 v1 改为“≤100 普通 map；>100 react-virtuoso”，与 P29 一致；不得再写 >50 分段。
9. T2 依赖句不要写“capability 字段均不阻塞”后再括号例外。精确写：P30 阶段 1 与 canonical url 前端保护不阻塞；B1 capability 字段阻塞 P30 阶段 3。
10. 再扫全篇以下真实残留必须为 0：`若跨页复用|跨页章节占位|若后续需要抽屉|通过抽屉打开|或 tab 切换|tab 更优|前端 v1 均不阻塞|>50 渲染分段|若 CodeBlock 带|可统一，非必修|title.*或 aria-describedby`。

保留冻结范围 P41/D5/E11、46 表面与内部锚点。完成后报告每个模式的实际命中数、结构计数、broken links 和 git status；不要只口头说明，先写入主文档。
