# 验证记录

task-id：`202608081323-runtime-structure-diagrams`

## 1. 症状级验收对象

- 文章：`研究笔记/大厂后端面试-源码级深度剖析/01-业务全景与总体架构.md`
- 新增章节：`5.2 从容器继续下钻：进程、线程与 goroutine`
- 新增资产：进程树、Gin API 并发、Analysis Worker 并发、Go GMP 四张 PNG
- 约束：新增章节不得保留 Mermaid 版；图片关系必须可回溯到源码、Compose 或明确标注的 runtime 机制／快照。

## 2. 事实准确性审计

逐图依据 `runtime-fact-ledger.md` 核对节点、父子进程、并发边界与数字口径。生成过程中发现并纠正以下歧义：

1. Generation Worker 被误画成多个实例；改为当前 Compose 的单个实例。
2. Caddy、Next、Gin、Hocuspocus 顶层卡片出现伪串联；删除未经源码证明的调用箭头。
3. Gin handler 与 API background tasks 出现歧义虚线；删除该线，正文改以共享资源解释。
4. Worker idle wait 被放入 autoscale 卡片；移回 worker loop 语义。
5. `layout-forcemap` 被视觉挂在语言 engine 下；改为由 Worker 成功后按需直接启动。
6. GMP 图的 P 卡片可能被理解为“一卡一个 GOMAXPROCS”；改为共享说明“P 数量由 GOMAXPROCS 决定”。

最终图不包含事实账本列出的八项禁止结论。

## 3. 文档门禁

运行 `verify-articles.js`：

| 指标 | 结果 |
| --- | ---: |
| Markdown 文件 | 14 |
| 总行数 | 5,682 |
| 本地链接 | 79 |
| 直接源码锚点 | 178 |
| 符号化源码锚点 | 5 |
| Mermaid block | 55 |
| failures | 0 |

运行 `verify-mermaid.mjs`：55 个既有 Mermaid block 全部真实解析，failures 为 0。

新增第 5 节专项断言：

- 5.2、5.2.1–5.2.4、5.3 六个标题各出现一次；
- 第 5 节共引用 5 张本地 PNG，路径全部存在；
- 新增 5.2 专题没有 Mermaid block；
- 四张新增图片与最终 Image Gen 输出逐字节一致。

## 4. 图片格式

`file` 验证四张图均为 1536×1024、8-bit RGB、non-interlaced PNG。SHA-256 记录见 `runtime-fact-ledger.md`。

## 5. 非变更项

- 未修改 backend、frontend 产品代码。
- 未重启或部署任何容器，未触碰正式前端 `:3000`。
- 运行态取证仅使用只读 `docker ps`、`docker inspect`、`docker top` 与 metrics 查询。
- 研究笔记及图片位于正式 Git 仓库之外；仓库内只提交任务审计文档。
