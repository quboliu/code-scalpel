# 03 设计 — console-monitor-redesign

## 扩展性设计（核心）
1. **图表套件** `src/components/viz/`（8 件，~500 行，零依赖）：theme（validate_palette.js 对白面校验过的分类 5 色 + 状态色 + 墨色 token）、Sparkline、StatTile、BarRow、Donut、ColumnTrend（堆叠日柱 + 悬停提示）、UtilBar、StatusStrip。规范遵循 dataviz skill：细标记、直接标签、≥2 系列必有图例、文字用墨色、状态色不冒充系列色。
2. **指标注册表**：页面 KPI = `StatTileProps[]` 配置数组渲染，新增指标 = 追加一条；趋势系列同为 `{key,label}[]` 注册式（消费后端 series key）。后端 timeseries series 以 key 寻址，两端契约向后兼容。

## /tack（配置资产台账）
运行时状态条（生成/Embedding/Token by provider 条形）→ 资产 KPI 六贴（工具/技能/工作流/记忆/Hooks/Flags，带分布提示与跳转）→ 分布图卡（技能/工具分类 BarRow + 记忆画像 Donut+最常用）→ 最近变更流（skills/hooks/memory 按 updated_at 合流）。六张导航卡删除。

## /tasks（运行仪表盘）
KPI 六贴（运行中/停滞/今日失败/会话成功率/均耗时/Token14d，spark 来自 timeseries）→ 近 14 天吞吐堆叠柱 + 任务状态 Donut + 语言分布 → Worker 池利用率 + 工具热点 Top8（错误率红标）→ 运行中列表（保留 TaskRow/停止）+ 停滞警示。FilterRail 与类型导航卡移除（过滤职责在 /tasks/all）。

## 限流预算
observability 四端点共享 0.2rps：overview/agent 与 useUnifiedTasks 同 queryKey 共享缓存零新增请求；timeseries 挂载取一次 staleTime 5min。

## 兼容/回滚
纯前端页面替换 + 后端纯新增端点；revert 对应 commit 即回滚。子页轻改用本地组件内部替换（调用点零改动）。
