# 04 部署与验证 —— V2 加 Package 视图

## 文档信息

- Task ID: 202605161304-graph-v2-package-view
- 日期: 2026-05-16

## 构建/编译检查

```bash
./node_modules/.bin/next build
# ✓ Compiled successfully （TS / lint 全通过）
```

修复了一次类型错误：`Map.entries()` 在 spread 时需要 ES2015+ target，改用 `Array.from(buckets.entries())` 和 `forEach` 解决。

## Dev 服务

```bash
pkill -f "next dev.*-p 3010"; rm -rf .next
setsid ./node_modules/.bin/next dev -p 3010 > /tmp/next-dev-3010.log 2>&1 < /dev/null &
# 等 ~13s，curl /login → 200，prewarm graph → 200 (6.5s 编完，二次 33ms)
```

第一次 dev 启动遇到 `Cannot find module './vendor-chunks/next.js'`（同前两次任务，是 `next build` 与 `next dev` 共用 `.next` 的已知问题）。`rm -rf .next` + setsid 重启即修复。

## 症状级验证（headless chromium + CDP）

脚本：`/tmp/pkgview-shot.mjs`

### 第一次跑（v1 算法：file_path 优先）

- 全部 538 节点都被归 `External`：说明 codescalpel 后端对该 codeset **不返 file_path**
- 必须换数据源

### 第二次跑（v2 算法：KGNode.package 字段）

- 顶层 tab：`tools 107 / contrib 25 / Other 5 / External 401`
- 问题：External 占比 74%，主项目的 server/raft/client/api 全归外部
- 调查：dump 节点 sample 发现后端 `package` 字段对项目内主代码做了截断（只剩 `"go.etcd"`），而 tools/contrib 的 package 字段是完整的（`"go.etcd.io"`），导致 first-segment 投票时 server/raft 的节点不能进 main

### 第三次跑（v3 算法：qualified_name 权威源）

- 顶层 tab：`etcd 176 / Other 1 / External 361`
- 进展：mainFirstSeg 正确选到 `go.etcd.io`，但是项目根 LCP 退化到 `go.etcd.io/`（不是 `go.etcd.io/etcd/`）
- 根因：mainQnames 里有 1 个 outlier `go.etcd.io/bbolt`（独立 module 同域名），把 LCP 拉短
- 结果：所有 etcd 主代码 strip 后第一段都是 `etcd`，被汇聚到单个 tab

### 第四次跑（v4 算法：qname + 单 bucket > 70% 自动下钻）

- **顶层 tab：`tools 113 / contrib 28 / server 14 / client 6 / api 6 / Other 10 / External 361`**
- 合计 538 = 全数匹配
- mainFirstSeg = `go.etcd.io` (177)，初始 root = `go.etcd.io/`，下钻 1 次到 `go.etcd.io/etcd/`，分桶后获得真正的项目内顶级包

### Toggle 与 URL state

| 操作 | URL | tabs |
| --- | --- | --- |
| 默认（无参数） | `/codesets/.../graph` | Packages 视图 |
| 点 🏛️ Architecture | `/codesets/.../graph?view=layer` | API Layer / Data Layer / Infrastructure Layer / Utility Layer / Entrypoints |
| 点 📦 Packages | `/codesets/.../graph` （裸 URL，不写默认值） | 包视图 |

切换 viewMode 时 activeLayerId 与 expandedContainers 自动清空（避免 stale id）。

### 截图证据

- `/tmp/pkgview-1-default.png` —— 默认 Packages 视图（toggle 高亮 📦，PACKAGES (7)，顶层 tab 是 tools/contrib/server/client/api/Other/External，画布上 LayerCluster 大方块按这些命名）
- `/tmp/pkgview-2-layer.png` —— Architecture 视图（toggle 高亮 🏛️，5 个启发式 layer 完整保留）
- `/tmp/pkgview-3-pkg-detail.png` —— 进入 tools 包后 Container 视图

## 验收项逐条对照

| 验收项 | 状态 |
| --- | --- |
| 默认进 `/graph` 不带参数 → 包视图 | ✅ |
| LayerTabs 左侧 📦 / 🏛️ 二选一切换器 | ✅ |
| 点 🏛️ → URL `?view=layer` + Layer tabs | ✅ |
| 点 📦 → 裸 URL + Packages tabs | ✅ |
| 切换 viewMode 自动清 activeLayerId | ✅ |
| 顶级 tab 按真实 Go 项目结构（tools/contrib/server/client/api） | ✅ |
| 小包合并 Other / 外部归 External | ✅ |
| 项目根 LCP 被 outlier 拉低时自动下钻 | ✅（70% 阈值下钻 ≤ 3 次） |
| Go 版本段 (v3 / v3.5) 跳过 | ✅ |
| `next build` 通过 | ✅ |
| chromium 症状级验证 | ✅ |

## 已知限制 / 待观察

- 后端 codescalpel 当前 graph endpoint 不返 file_path，导致依赖 qname 派生。如果后续数据库表恢复 file_path 字段，包视图会更精准（路径就是文件系统真实层级）
- External 361 节点占 67%，但这是数据本身的局限（receiver-only qname 如 `(raftNode)` 无法解析 import path）。算法不应背锅
- 进入 tools 包后 Container 是 Louvain `Cluster A/B/C/D/E`（不是子目录名）——containers.ts 的 `shouldFallbackToCommunity` 触发，因为 tools 子目录下的 qname 缺乏统一前缀。后续若想做更彻底的"完全按目录"也可考虑改 containers.ts 强制 folder strategy，但本任务范围外
