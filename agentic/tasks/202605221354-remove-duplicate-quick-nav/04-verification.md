# 部署与验证

## 文档信息

- Task ID: 202605221354-remove-duplicate-quick-nav
- 日期: 2026-05-22

## 代码审查

具体代码实施由 subagent `Beauvoir`（spark 模型）完成。当前代理复核结果：

- 只修改了 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`。
- 已删除本地 `QuickLink` 组件。
- 已删除 “Quick Navigation / 快速导航” 区块。
- 已清理不再使用的 `FileCode2`、`GitBranch`、`MessageSquare`、`Flame`、`ArrowRight` import。
- `Library`、`Link` 等仍被 Profile Card 区域使用，未误删。

## 构建与检查

| 验证项 | 结果 | 说明 |
| --- | --- | --- |
| `npm run build` | 通过 | Next.js 生产构建成功，`/codesets/[id]` bundle 从 9.98 kB 降至 9.22 kB |
| `npm run lint` | 未完成 | 当前项目未初始化 Next ESLint 配置，命令进入交互式配置选择后退出，不能作为本任务验证依据 |

## Docker 部署

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

结果：

- `code-scalpel:latest` 重新构建成功。
- `codescalpel-frontend` 重新创建并启动。
- Compose 因依赖关系同时检查/重启了 `codescalpel-server`，最终服务正常启动。

## 浏览器症状级验证

目标页：

```text
http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
```

使用 headless Chromium 登录后验证：

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| 页面不再显示 “快速导航 / Quick Navigation” | 通过 | `hasQuickNavigation=false` |
| 顶部 Overview tab 存在 | 通过 | 文本 `概览` |
| 顶部 Graph tab 存在 | 通过 | 文本 `图谱` |
| 顶部 Files tab 存在 | 通过 | 文本 `文件` |
| 顶部 Space tab 存在 | 通过 | 文本 `Space` |
| 顶部 Q&A tab 存在 | 通过 | 文本 `问答` |
| 顶部 Agent tab 存在 | 通过 | 文本 `Agent卡组` |
| 顶部 Profiling tab 存在 | 通过 | 文本 `性能` |
| Profile Card 仍显示 | 通过 | `hasProfileCard=true` |

## 已知限制

- 未清理 i18n 中可能成为死键的 `projectOverview.graphView`、`projectOverview.fileBrowser` 等文案，避免扩大本次删除范围。
- `npm run lint` 需要先完成项目级 ESLint 初始化后才能作为自动验证项。
