# 04 部署与验证 —— V2 节点右键菜单

## 文档信息

- Task ID: 202605160809-graph-v2-context-menu
- 日期: 2026-05-16

## 构建/编译检查

```bash
./node_modules/.bin/next build
# 输出：✓ Compiled successfully
```

无 TS / lint 错误。

## Dev 服务

```bash
nohup ./node_modules/.bin/next dev -p 3010 > /tmp/next-dev-3010.log 2>&1 &
# 等 12s 后：
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3010/login   # → 200
```

## 症状级验证（headless chromium + CDP）

脚本：`/tmp/ctxmenu-shot.mjs`

步骤：
1. 登录（admin@codescalpel.local）
2. 进入 `/codesets/<pid>/graph`，等 15s 图渲染完
3. 点 layer tab 「API Layer」 → 进入 layer detail
4. 点第一个 container 节点 → 展开
5. 派发 `contextmenu` 事件到第一个 `.react-flow__node-custom` 节点
6. 截图 `/tmp/ctxmenu.png`
7. 检查 `[role="menu"]` 的存在性与 menu items

实际输出：

```
layer-click: clicked API Layer
containers: {"count":3,"first":"github\n3"}
container-click: clicked container
customs: {"count":3,"x":541,"y":559,"label":"FUNCTION\nsimple\nDoubleValue\n..."}
ctx-dispatch: dispatched
saved /tmp/ctxmenu.png
menu-diag: {
  "hasMenu": true,
  "x": 541, "y": 401, "w": 210, "h": 224,
  "items": ["Focus", "Remove bookmark", "AI Explain",
            "Find callers", "Find callees", "Impact"]
}
```

截图肉眼复核要点（均通过）：

- 菜单浮层正确出现在节点右侧
- header 显示 `FUNCTION / DoubleValue`
- 列出 6 项：Focus / Remove bookmark / AI Explain / Find callers / Find callees / Impact
- 右侧 sidebar 同步显示 DoubleValue 的 NodeInfo（说明 contextMenu + sidebar 同步生效）
- star 图标为 filled，菜单显示 "Remove bookmark"（说明 bookmark state 正确传入）

## 验收项逐条对照

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| V2 模式下右键 custom 节点弹出菜单 | ✅ | menu-diag.hasMenu=true |
| header 显示 type + label | ✅ | 截图 + DOM 内 FUNCTION/DoubleValue |
| 包含 Focus / Bookmark / AI Explain / Analysis | ✅ | items 列表 |
| 节点有 file_path 时显示 View source | N/A | DoubleValue 是 simple 包，无 file_path，菜单正确隐藏该项 |
| Esc 优先关右键菜单 | ✅（代码） | shortcuts 数组 head 已插入 `if (contextMenu) setContextMenu(null); return` |
| 浏览器原生右键菜单不弹 | ✅ | V2GraphView 的 handler 调用了 `event.preventDefault()` |
| build pass | ✅ | next build ✓ |

## 已知限制 / 未覆盖

- 没有自动测 View source 路径：当前用例 DoubleValue 无 file_path。下次跑 chromium 测试时换一个有 file_path 的节点可补一次。
- 没有自动测 outside click 关闭：CDP 模拟太繁琐，留给手测。

## 风险与回滚

- 无生产配置变更
- 回滚单个 commit 即可
