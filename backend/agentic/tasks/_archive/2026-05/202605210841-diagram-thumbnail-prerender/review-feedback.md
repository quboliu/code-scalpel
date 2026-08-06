# 方案评审记录

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21
- 评审对象: `03-design.md`（V1）
- 评审方: 本机 agent CLI —— `agy` / `gemini` / `opencode`

## 评审执行情况

| 工具 | 结果 |
| --- | --- |
| `agy` | ❌ 未完成。非交互模式需 Google OAuth 登录，30s 超时退出。经用户确认放弃。 |
| `gemini` | ✅ 完成（`--approval-mode plan` 只读模式） |
| `opencode` | ✅ 完成（`opencode run`，DeepSeek 后端） |

提示词见 `/tmp/thumbnail-review-prompt.txt`（要求只评审、不改文件，逐条回答
`03-design.md` 第九节 6 个问题 + A1/A2 推荐 + 架构缺陷 + 失败模式 + 实施顺序）。

## gemini 评审要点

- **A1 vs A2**：强烈推荐 **A1（Kroki）**。理由：架构一致性、收拢超时/重试/
  监控；server 镜像 `apt install graphviz` 属反模式；未来接入新图种零成本。
- **Q2**：缩略图渲染**不应挂进 `Indexer.Index()`**，应拆为独立 job 类型
  （`thumbnail_jobs`）——违背单一职责，渲染超时不应连累 LLM token。
- **Q3**：server 代理路由是务实最优解；补充显式 `ETag`、预留 CDN 缓存能力。
- **Q4**：SVG 合适，`<img>` 自带脚本沙箱，无需 WebP 栅格化。
- **Q5**：**不要在 `internal/bootstrap/` 扫描回填**——重启 / 多实例会引发
  队列风暴。改用一次性 CLI 脚本或内部 Admin API。
- **架构缺陷**：缺状态机。建议加 `thumbnail_status`（`pending`/`ready`/
  `failed`），前端仅 `ready` 走 `<img>`，消除等待 404 抖动。
- **风险**：mermaid 无头浏览器 OOM / 渲染雪崩（需严格超时 + 并发限制）；
  PlantUML `!include` 的 SSRF/XXE（需 Docker 网络隔离）；回滚后 MinIO 孤儿对象。

## opencode 评审要点

- **A1 vs A2**：推荐 **A2**。理由：graphviz 用 `dot -Tsvg`（二进制 <5MB、
  零容器、零网络）是明显最优；Kroki 统一收益要到第 5+ 引擎才显现，当前
  4 引擎已覆盖 3 个，引入 Kroki 的 Java 堆 + 2~3 容器与收益不成比例。
  折中：A2 + mermaid 用独立轻量渲染端点。
- **Q2**：不推荐内联同步执行，是设计缺陷。Runner batch=4 顺序执行，一张
  mermaid 卡住会阻塞同 batch 其余 job。若坚持 inline，**至少必须加
  `context.WithTimeout`**（graphviz/d2/plantuml 5s、mermaid 15s）。
- **Q3**：server 代理路由正确，无更优解；补 `Content-Security-Policy:
  default-src 'none'; img-src 'self'` 响应头。
- **Q4**：SVG 足够；代理 handler 应做 SVG 最小清洗（strip `<script>` 与
  外部 `href`）作纵深防御。
- **Q5**：基本稳妥但有队列争用——回填 job 会把用户 job 堵在队尾，建议
  降优先级或分批入队。
- **架构缺陷**：Indexer 职责膨胀；diagram 删除未级联删 MinIO 对象；
  `?v=updated_at` 秒级精度，同秒两次更新会撞缓存（建议版本列或 timestamptz）。
- **风险**：mermaid OOM/hang（无超时则 Runner goroutine 永久阻塞）；渲染
  后端宕机；SVG 大小炸弹（Upload 无大小限制）；mermaid 容器 SSRF（必须
  设无网络出站）；缩略图端点鉴权未明确。
- **定级**：新增 compose 容器属部署变更，应为 **P 级**，需补风险评估与
  回滚步骤。

## 综合结论

- 两家一致认可主方案，并一致指出：渲染应与 `Indexer.Index()` 解耦、
  必须加渲染超时、mermaid 容器必须网络隔离、SVG 需清洗、回滚需清孤儿对象。
- 分歧仅在渲染后端 A1 / A2。
- 据评审，任务定级由 A 上调为 **P**（部署变更 + `thumbnail_status` 库结构
  变更）。
- 全部修订已并入 `03-design.md` 第十节。
