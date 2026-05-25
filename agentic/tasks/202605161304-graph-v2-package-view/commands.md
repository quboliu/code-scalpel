# 命令与工具记录

## 文档信息

- Task ID: 202605161304-graph-v2-package-view
- 日期: 2026-05-16

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `grep -n` LayerTabs / V2GraphView | 摸清当前 Layer 派生链路 | ✅ |
| 2 | 读 containers.ts 全文 | 确认 commonPrefix + firstSegment 可复用 | ✅ |
| 3 | `next build` 第 1 次 | 类型/lint | ❌ `Map.entries()` spread → ES2015+ 报错 |
| 4 | Edit packageDetector.ts (Array.from + forEach) | 修类型错 | ✅ |
| 5 | `next build` 第 2 次 | 再编译 | ✅ ✓ Compiled successfully |
| 6 | `pkill + setsid next dev` 第 1 次 | 起 dev | ❌ `Cannot find module ./vendor-chunks/next.js`（build 与 dev 共用 .next 已知问题） |
| 7 | `rm -rf .next + setsid next dev` 第 2 次 | clean 重启 | ✅ listen 3010 |
| 8 | `curl /codesets/.../graph` 预热 | 强制 dev compile | ✅ 6.5s 编完 |
| 9 | `node /tmp/pkgview-shot.mjs` (v1: file_path) | 第 1 次跑 chromium | ❌ 538 全 External（后端无 file_path） |
| 10 | rewrite packageDetector → KGNode.package | v2 算法 | partial：tools/contrib OK，server/raft 全 External |
| 11 | 临时加 console.log 到 V2GraphPage + `node /tmp/pkg-debug.mjs` | sample 真实节点数据 | ✅ 发现 qname 干净 / package 字段被截断 |
| 12 | rewrite packageDetector → qname | v3 算法 | partial：仅 etcd 1 个 tab（bbolt outlier 拉短 LCP） |
| 13 | 加 console.log 看 root | sample root 值 | ✅ root="go.etcd.io/" |
| 14 | 加自动下钻（单 bucket > 70%） | v4 算法 | ✅ tools/contrib/server/client/api/Other/External |
| 15 | 移除 console debug | 清理 | ✅ |
| 16 | `next build` 最终 | 验收 | ✅ |
| 17 | git add + commit + push | 提交 | 待执行 |

## 失败 / 反复点（4 次迭代调优）

| 版本 | 算法 | 失败原因 |
| --- | --- | --- |
| v1 | file_path 优先 | 后端不返 file_path，全归 External |
| v2 | KGNode.package | package 字段被截断（"go.etcd"），server/raft 节点被错归 |
| v3 | qname + 主域 LCP | 单一 outlier (`go.etcd.io/bbolt`) 拉低 LCP 到 `go.etcd.io/`，all etcd 全归一个 tab |
| v4 | qname + 自适应下钻 | ✅ 成功 |

**调试纪律落实**：每一次 chromium 跑完都拿到了"看得见"的症状级证据（tab 文本 + URL + 节点 count），没有靠"理论上应该可以"判断。第 2 次失败时立刻临时加 console.log 拿到真实节点 sample，再决定下一步算法，没有再猜测。
