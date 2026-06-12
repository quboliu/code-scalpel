# 部署与验证：M2 四产物流水线与术语册（含七轮 dogfooding 战记）

## 构建与单测

P1/P2 及六次修复均经全量 `go build ./... && go test ./...` + 前端 tsc/next build 门禁（各 codex 报告与 commit 记录在案）。

## dogfooding 实跑（对 code-scalpel 自身，79,441 节点）

七轮迭代逐轮击破真实缺陷，全部转化为代码修复 + 测试固化：

| 轮 | 击破的缺陷 | 修复 |
| --- | --- | --- |
| 1-2 | generation-worker 缺 Neo4j 配置；lexicon 零候选静默成功（fail-closed 缺口）；Space 拒收 .mmd | compose env + 三处代码修复（红灯先行） |
| 3 | embedding 模型名不匹配 SiliconFlow（20012） | 默认模型改 BAAI/bge-m3@1024（与 DB 既有向量一致） |
| 4 | normalizer 响应解析脆弱（unexpected EOF ×3） | per-request MaxTokens + 围栏剥离 + 截断三类诊断 + 确定性拆桶；lexicon 1331 条首次产出 |
| 5-6 | dimensions 参数被固定维度模型拒收（20015）；generation-worker 无 build 段导致镜像未更新；DEEPSEEK_TIMEOUT 重复键 90s 胜出 | dimensions 条件携带 + 响应维度 fail-closed；部署纪律修正（重建必须连同 worker 服务；env 改原行） |
| 7 | 自产物回流污染（lexicon 锚定到 readme 轨幻觉导读）；项目级断粮 | artifacts/ 证据源隔离 + readme 轨 ListPackages 接地 + 源码 README 补充通道 + 项目级自底向上蒸馏（唯一主源原则落地） |

## 终态（analysis_version 01d1c0cd，四轨同版本全绿）

- enrich：25,723 节点写入 1024 维向量（间隔采样证实吞吐 ~44 节点/秒）
- lexicon：概念 311 条（项目级 141 + 模块级 170，evidence 全部锚定真实包/模块）+ 符号册 1,745 条；质量审计 dropped=0
- readme / diagram：接地导读 + 架构图入图集；四件导出齐备（lexicon.md 含 Reconstruction Prompt 分节 / lexicon.csv / symbols.md / symbols.csv）
- 前端门禁：/codesets/:id/lexicon 双 tab puppeteer 验证 console error 0，截图 /tmp/m2-lexicon-*.png
- M7 搭车证据：同项目 42,078 节点带布局坐标、289 个 LayoutCommunity（布局管道 live 实跑）

## 验收对照（ADR 0020 §七）

- [x] 四轨自动产出且双形态可访问
- [x] 轨间隔离（多轮单轨失败从未影响他轨）
- [x] 同版本幂等（重复派发与单轨重置重跑均验证）
- [x] 术语册经用户多轮过目并驱动两次定义修订（实现清单→复现级概念→双子模块），终版认可
