# 命令与工具记录

## 文档信息

- Task ID: 202605160809-graph-v2-context-menu
- 日期: 2026-05-16

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep -n "nodeTypes\|type: '" V2GraphView.tsx` | 确认 RF nodeTypes (custom/container/layer-cluster) | ✅ 找到 |
| 2 | `grep -n "onClick\|onLayerSelect\|onContainerToggle" V2GraphView.tsx` | 看现有事件链结构 | ✅ |
| 3 | `./node_modules/.bin/next build` | TS / lint 编译检查 | ✅ ✓ Compiled successfully |
| 4 | `rm -rf .next && nohup ./node_modules/.bin/next dev -p 3010 ...` | 起 dev | ✅ login 返回 200 |
| 5 | `node /tmp/ctxmenu-shot.mjs` (第一次) | chromium 右键探测 | ❌ NO CUSTOM NODE（默认 overview 没 custom 节点） |
| 6 | `node /tmp/ctxmenu-shot.mjs` (修正后) | 增加 layer tab 点击 + container 展开步骤 | ✅ menu items 完整 |
| 7 | `git add docs/.../202605160809-graph-v2-context-menu/ _v2/components/NodeContextMenu.tsx _v2/components/V2GraphView.tsx _v2/V2GraphPage.tsx` | 准备提交 | 待执行 |
| 8 | `git commit / push` | 提交并推送 | 待执行 |

## 失败 / 反复点

- 第 5 次截图脚本：以为登录后等 15s 就能直接看到 custom 节点。证据说话 —— 抓出的截图显示默认是 Overview，画布只有 layer-cluster。改脚本：先点 layer tab 进 layer detail，再点 container 展开，才出现 custom node。
- 第 5 次脚本的 layer tab 匹配 regex `/^(API|...)$/` 漏掉 "API Layer"（多了空格 + Layer 后缀），改为 `/Layer|Entrypoints/` 通过。
