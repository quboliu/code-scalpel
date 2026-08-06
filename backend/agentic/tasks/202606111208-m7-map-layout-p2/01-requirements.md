# 01 需求分析

## 文档信息

- Task ID: 202606111208-m7-map-layout-p2
- 需求标题: M7 地图级确定性布局 P2
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: ADR 0021, /tmp/m7-p1-report.md

## 1. 需求背景

P1 已完成后端全量布局预计算、坐标写回、社区锚点与社区对聚合写回 Neo4j。P2 要把预计算布局变成前端可消费的稳定地图体验，并补上增量分析后的局部重排入口。

## 2. 目标与非目标

### 2.1 目标

- graph API 节点响应携带 `layout_x/layout_y/community_id/layout_version`，响应体同时携带 graph 版本与 layout 版本。
- 新增 L1 社区视图 API，返回 `communities` 与 `community_edges`，隐藏 Neo4j 派生结构细节。
- V2 React Flow 页面优先消费预计算坐标；坐标缺失或版本落后时显式提示“布局生成中”并降级到现有客户端布局。
- 实现 L1/L2/L3 三级语义缩放与分类定形边几何，边几何由端点坐标、语义类和车道序纯函数决定。
- 增量入口按 `WriteIRIncremental` 变更集映射受影响社区，仅重排受影响社区内部；结构剧变才全量重算。
- 增加 API 形态、前端类型构建、增量不变性测试。

### 2.2 非目标

- 不改 legacy G6 页面。
- 不引入逐边寻路、避障或存储 polyline。
- 不改 `pkg/artifact/pkg/lexicon`。
- 不跑 git 或 docker。
- 不做 P3 最大 live 项目性能实跑。

## 3. 用户故事

1. 作为图谱使用者，我希望打开 V2 图谱时节点使用后端稳定坐标，以便跨会话位置不漂移。
2. 作为图谱使用者，我希望先看社区干线，再逐层进入文件和符号，以便在大图中有地图级导航。
3. 作为图谱使用者，我希望布局版本落后时看到明确提示，以便知道当前视图只是临时降级。
4. 作为前端开发者，我希望 L1 API 已经返回社区聚合结构，以便前端不理解 Neo4j 内部派生节点/关系。
5. 作为后端维护者，我希望增量分析只扰动受影响社区，以便未变化区域坐标逐字节稳定。

## 4. 输入与输出

### 4.1 输入

- 用户输入: V2 图谱页面访问、社区点击、缩放/平移。
- 系统输入: Neo4j 中 `layout_*` 节点属性、`LayoutCommunity` 派生节点与 `LAYOUT_COMMUNITY_EDGE` 聚合关系、最新成功 graph version。
- 依赖输入: `WriteIRIncremental` 写入统计与变更节点集合。

### 4.2 输出

- 页面/接口输出: 扩展后的 graph API、L1 communities API、V2 三级图谱视图。
- 数据输出: 受影响社区内部节点新坐标，必要时全量 layout version。
- 日志/指标输出: 本切片不新增指标；复用布局预计算日志与验证报告。

## 5. 影响范围

- 后端: `pkg/api/graph`, `pkg/graph/layout`, `pkg/graph/neo4j`, `pkg/worker`。
- 前端: `web/app/src/lib/api.ts`, `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2`。
- 测试: API DTO/handler/service 单测、layout 增量不变性单测、worker 接缝单测、前端 `tsc` 与 `next build`。
- 存储: 只读取/更新既有 Neo4j layout 属性与 P1 派生结构，不新增业务表。

## 6. 约束条件

- 技术约束: React Flow 第一档复用；边形态必须是纯函数；视口裁剪与边数上限必须存在。
- 兼容性约束: 旧 graph API 消费者继续可读新增字段；缺坐标时不能白屏。
- 安全/权限约束: 新 L1 API 必须沿用项目访问校验。
- 执行约束: 不跑 git/docker；Go 构建测试使用 `/tmp` 下 GOCACHE。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 现有 graph API 只采样 800 节点 | L2/L3 不是全量地图 | 中 | P2 保持现有采样语义，但 L1 用聚合 API；报告标注 P3 前需补按社区分页/视口查询 |
| React Flow 大边数性能不足 | 交互卡顿 | 中 | 每视图设置硬上限与 `+N` 聚合提示，P3 用 perf 闸门判断是否晋级 |
| 增量变更集当前只有计数 | 无法定位社区 | 高 | 扩展 `IncrementalWriteStats` 携带变更节点 id；worker 接入新接口 |
| layout version 与 graph version 口径不一致 | 前端误判稳定 | 中 | API 同时返回两者，前端仅在相等且节点有坐标时走预计算路径 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | graph API 形态 | 节点有 layout 字段，响应有 `graph_version/layout_version` | 1, 3 |
| AC-2 | L1 API 形态 | 返回 communities 与 community_edges，携带版本字段 | 2, 4 |
| AC-3 | V2 消费预计算布局 | 有坐标时不跑 ELK 主路径；版本缺失/落后时显示“布局生成中” | 1, 3 |
| AC-4 | 三级缩放与边形态 | L1/L2/L3 各有固定边形态、语义样式、边上限与 `+N` | 2 |
| AC-5 | 增量不变性 | 未受影响社区坐标逐字节不变单测通过 | 5 |
| AC-6 | 必跑验证 | `go build ./... && go test ./...`、`npx tsc --noEmit && npm run build` 实际执行 | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；用户已给清晰切片与验证命令。
- 是否存在阻塞: 暂无。
