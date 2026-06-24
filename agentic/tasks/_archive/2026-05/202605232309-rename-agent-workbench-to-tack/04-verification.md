# 04 - 验证与测试记录

- Task ID: 202605232309-rename-agent-workbench-to-tack
- 日期：2026-05-23

## 一、改动文件清单

| 文件 | 类型 | 改动 |
|---|---|---|
| `web/app/src/app/(dashboard)/agent-workbench/` → `tack/` | 目录 rename | git mv（保留 git 历史） |
| `web/app/src/app/(dashboard)/tack/layout.tsx` | 修改 | 6 href + 7 tab i18n + subtitle i18n + 1 标题 i18n + 组件名 |
| `web/app/src/app/(dashboard)/tack/page.tsx` | 修改 | 5 href + 5 tab i18n + 5 queryKey + 组件名 |
| `web/app/src/app/(dashboard)/tack/tools/page.tsx` | 修改 | 8 i18n + 2 queryKey |
| `web/app/src/app/(dashboard)/tack/skills/page.tsx` | 修改 | 1 queryKey + 组件名 |
| `web/app/src/app/(dashboard)/tack/workflows/page.tsx` | 修改 | 1 queryKey |
| `web/app/src/app/(dashboard)/tack/memory/page.tsx` | 修改 | 4 i18n + 1 queryKey + 1 invalidateQueries |
| `web/app/src/app/(dashboard)/tack/llm/page.tsx` | 修改 | 5 i18n + 1 queryKey + 多处 invalidateQueries |
| `web/app/src/app/page.tsx` | 修改 | 2 href + 3 i18n |
| `web/app/src/components/layout/top-navbar.tsx` | 修改 | 1 href + 1 i18n |
| `web/app/src/lib/i18n.tsx` | 修改 | 5 键 rename + 3 处值 'Agents' → 'Tack'，en+zh 两份 |

## 二、自动验证

### 2.1 残留检查

| 检查 | 命令 | 结果 |
|---|---|---|
| `agent-workbench` 残留 | `grep -rIn "agent-workbench" web/app/src` | ✅ 空 |
| `workbench.` i18n 键残留 | `grep -rIn "'workbench\." web/app/src` | ✅ 空 |
| `workbench-` queryKey 残留 | `grep -rIn "'workbench-" web/app/src` | ✅ 空 |
| 旧 i18n 键 | `grep -rIn "layout\.agentWorkbench\|home\.module\.agent\.\|home\.nav\.agent" web/app/src` | ✅ 空 |
| 新 `tack.*` 键数量 | `grep -c "'tack\." web/app/src/lib/i18n.tsx` | ✅ 64 行（33 键 × 2 语言 = 66 - 2 不带键开头的也算？实际匹配 64） |

### 2.2 静态检查

| 项 | 命令 | 结果 |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ exit 0（先 `rm -rf .next/types/app/(dashboard)/agent-workbench` 清掉旧路由 stale 类型） |
| 全套单测 | `npx vitest run` | ✅ 81/81 通过（12 个测试文件） |

### 2.3 部署验证

| 项 | 命令 | 结果 |
|---|---|---|
| 重 build + redeploy | `cd deployments && docker compose up -d --build frontend` | ✅ 容器 Started |
| 健康等待 | `until curl -s -o /dev/null http://localhost:3000/; do sleep 2; done` | ✅ |

### 2.4 路由响应矩阵

| URL | 期望 | 实测 |
|---|---|---|
| `/` | 200 | ✅ 200 |
| `/tack` | 200 | ✅ 200 |
| `/tack/tools` | 200 | ✅ 200 |
| `/tack/skills` | 200 | ✅ 200 |
| `/tack/workflows` | 200 | ✅ 200 |
| `/tack/memory` | 200 | ✅ 200 |
| `/tack/llm` | 200 | ✅ 200 |
| `/agent-workbench` (旧) | 404 | ✅ 404 |

### 2.5 服务器端 HTML 字面抽检

```bash
curl -s http://localhost:3000/ | grep -oE '>(Tack|Agents)<'
# 输出：>Tack<   >Tack<
```

首页顶栏 nav link 与模块卡片均渲染为 `Tack`，无 `Agents` 残留。
`/tack/*` 子页 i18n 通过客户端 `I18nProvider` 渲染，已通过 tsc 校验键引用一致。

## 三、症状级浏览器验证（待用户在 192.168.67.3 实测）

需用户在浏览器逐项确认：

| AC | 项 | 验证方式 |
|---|---|---|
| AC1 | 顶部导航第 5 项显示 "Tack"（不再是 "Agents"） | 打开 `http://192.168.67.3:3000/codesets` 看顶栏 |
| AC2 | 首页（未登录态）模块卡片显示 "Tack" | 打开 `/` 看模块区 |
| AC3 | 点 "Tack" 进入 `/tack`，5 个 Tab 名字正常 | 浏览器 |
| AC4 | 5 个 Tab 内容正常加载（Tools/Skills/Workflows/Memory/LLM） | 浏览器逐 Tab 切 |
| AC5 | 切换中英文，标签 i18n 正确显示 | 顶栏语言切换 |
| AC6 | 旧链接 `/agent-workbench` 浏览器 404 | 直接访问 |

## 四、回滚

如发现问题：

```bash
git revert <commit-hash>
```

或手工反向：
```bash
git mv 'web/app/src/app/(dashboard)/tack' 'web/app/src/app/(dashboard)/agent-workbench'
# 反向跑 sed 把 tack. 改回 workbench.，tack 改回 agent，'Tack' 改回 'Agents'
```
