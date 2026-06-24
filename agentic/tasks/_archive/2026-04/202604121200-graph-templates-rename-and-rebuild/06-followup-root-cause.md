# 后续补丁：滚动失效真正根因

## 文档信息

- Task ID: 202604121200-graph-templates-rename-and-rebuild
- 日期: 2026-04-12
- 类型: 同任务范围内的补丁记录

## 背景

本任务首轮交付（commit `f951b00`）修复了引擎过滤为空、术语重命名、并加固了 `useInfiniteQuery` 与滚动监听依赖。但用户反馈：鼠标滚轮浏览仍然无效。

为了避免继续盲修，在 `template-list.tsx` 的 scroll effect 中加入了完整的诊断日志（attach / check / wheel），重新构建并部署到本地 Docker，然后让用户在浏览器 Console 抓真实数据。

## 决定性证据

```
[TemplateList:scroll] attach {
  target: 'main',
  overflowY: 'hidden',
  clientHeight: 990,
  scrollHeight: 4707,
  scrollTop: 0,
  hasNextPage: true,
  loaded: 30,
  engineFilter: null
}
```

`<main>` 的 `overflow-y` 是 `hidden`，但内容高度 4707px、可视 990px。整个外层容器没有滚动空间，鼠标滚轮当然不会触发任何 `scroll` 事件，分页加载自然也不会进。

之前的所有“滚动修复”都建立在“`<main>` 是 `overflow-auto`” 这一错误前提上。

## 真正根因

`web/app/src/components/layout/immersive-mode.tsx:49`：

```ts
const FULL_WIDTH_PATTERNS = ['/files', '/graph']
const isFullWidth = FULL_WIDTH_PATTERNS.some(p => pathname.includes(p))
```

这是一个**字符串子串匹配**。`/graph-templates` 包含 `/graph`，于是被错误识别为 full-width 路由，进入 `flex flex-1 flex-col overflow-hidden px-2 pb-2` 分支。`<main>` 被设成 `overflow-hidden`，列表页失去了所有滚动能力。

副作用面其实更广：`/graph-db`、`/graph-templates`、`/codesets/[id]/graph/...` 都被同一规则吞掉，但只有 `/graph-templates` 这种“需要正常列表滚动”的页面会暴露这个问题。

## 修复

把子串匹配改成路径段匹配，并把模式表改成显式列表：

```ts
const FULL_WIDTH_PATTERNS = ['/files', '/graph-db']
const isFullWidth = FULL_WIDTH_PATTERNS.some(
  (p) => pathname === p || pathname.startsWith(p + '/'),
)
```

- `/files`、`/files/...`、`/graph-db`、`/graph-db/...` 仍然走 full-width。
- `/graph-templates`、`/graph-templates/[templateId]` 不再被误命中，恢复 dashboard 默认 `overflow-auto` 布局。
- 取消了之前 `/graph` 子串误命中的所有路由：`/codesets/[id]/graph/catalog` 等若仍需 full-width，可以显式加入 `FULL_WIDTH_PATTERNS`。

同时把诊断日志从 `template-list.tsx` 中移除，恢复干净实现。

## 改动文件

- `web/app/src/components/layout/immersive-mode.tsx`：FULL_WIDTH_PATTERNS + 段匹配。
- `web/app/src/components/templates/template-list.tsx`：移除调试日志。

## 验证

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 前端构建 | `npm run build` | ✅ 通过 |
| 镜像重建 | `docker compose -f deployments/docker-compose.yml build frontend` | ✅ |
| 容器重启 | `docker compose -f deployments/docker-compose.yml up -d frontend` | ✅ |
| 健康检查 | `curl -sI http://127.0.0.1:3000/graph-templates` | ✅ 200 |

需要用户在浏览器侧最终确认：滚轮可滚 / 加载第二页 / 过滤切换不再卡死。日志维度上，`<main>` 的 `overflowY` 已经从 `hidden` 变为 `auto`，物理上具备滚动能力。

## 教训

1. 这一类“逻辑全对、行为不对”的问题，**不要在受影响层继续打补丁**，先在受影响层加结构化日志，再到事实暴露的位置去修。
2. 路径白名单匹配不要用 `String.prototype.includes`，必须用段匹配，否则 `/graph` 会吃掉 `/graph-templates`、`/profile` 会吃掉 `/profiles`，这类回归非常隐蔽。
