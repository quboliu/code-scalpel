# 03 - 方案设计

- Task ID: 202605232309-rename-agent-workbench-to-tack
- 日期：2026-05-23

## 一、候选方案对比

| 维度 | A: 完整改名 | B: 仅 URL 改名 | C: URL + 标签 + 部分 i18n |
|---|---|---|---|
| 改动面 | 大（74 行 i18n + 8 文件） | 小（5 行） | 中 |
| 命名一致性 | ✅ 全仓库无 workbench/agent 混淆 | ❌ i18n 仍叫 workbench | ⚠ 部分残留 |
| 后续 `/workbench` 模块上线 grep 难度 | 干净 | 仍会撞 `workbench.*` 键名 | 半干净 |
| 失败回滚成本 | git revert 单 commit | 同 | 同 |
| 用户期望 | ✅ 三问全选最深 | ❌ | ❌ |

**最终选择：A（完整改名）**——用户在三连问中选了最彻底的组合（路由改 + 标签改 + 键名改），且本任务存在的根本动机就是给即将到来的 `/workbench` 腾出命名空间。

## 二、变更点清单

### 2.1 目录重命名

```bash
git mv 'web/app/src/app/(dashboard)/agent-workbench' \
       'web/app/src/app/(dashboard)/tack'
```

### 2.2 字面替换矩阵

| 文件 | 替换规则 | 数量 |
|---|---|---|
| `tack/layout.tsx` | `/agent-workbench` → `/tack`；`workbench.` → `tack.`；`layout.agentWorkbench` → `layout.tack` | ~9 |
| `tack/page.tsx` | `/agent-workbench` → `/tack`；`workbench.` → `tack.` | ~10 |
| `tack/tools/page.tsx` | `workbench.` → `tack.` | 8 |
| `tack/skills/page.tsx` | `workbench.` → `tack.` | 3+ |
| `tack/workflows/page.tsx` | `workbench.` → `tack.` | 3+ |
| `tack/memory/page.tsx` | `workbench.` → `tack.` | 4 |
| `tack/llm/page.tsx` | `workbench.` → `tack.` | 5 |
| `web/app/src/app/page.tsx` | `/agent-workbench` → `/tack`；`home.module.agent.` → `home.module.tack.`；`home.nav.agent` → `home.nav.tack` | 5 |
| `web/app/src/components/layout/top-navbar.tsx` | `/agent-workbench` → `/tack`；`layout.agentWorkbench` → `layout.tack` | 2 |
| `web/app/src/lib/i18n.tsx` | 见 2.3 | 74+6 |

### 2.3 i18n.tsx 替换规则

en + zh 两块，每条键替换并按需改值：

```text
# 键名替换（值不变）
'workbench.'  → 'tack.'                      （33 键 × 2 语言 = 66 行）
'layout.agentWorkbench'  → 'layout.tack'     （1 键 × 2 = 2 行）
'home.nav.agent'         → 'home.nav.tack'   （1 键 × 2 = 2 行）
'home.module.agent.'     → 'home.module.tack.' （2 键 × 2 = 4 行）

# 值变化
'layout.tack': 'Agents'    → 'Tack'         （2 行：en + zh）
'home.nav.tack': 'Agents'  → 'Tack'         （2 行）
'home.module.tack.title': 'Agents' → 'Tack' （2 行）
```

### 2.4 实施步骤（顺序）

1. `git mv (dashboard)/agent-workbench (dashboard)/tack`（保留 git 历史）
2. 在 `tack/` 内部用 Edit 工具批量改路径与 i18n 键（每文件一次性改完）
3. 改 `app/page.tsx` 与 `top-navbar.tsx`
4. 改 `i18n.tsx`：先键名后值
5. `npx tsc --noEmit` 确认零类型错误
6. `grep -rIn "agent-workbench\|workbench\." web/app/src` 应只剩 i18n.tsx 之外为空（不含 docs/change）
7. `npx vitest run` 跑现有单测
8. `docker compose up -d --build frontend` 重建前端
9. `curl /` `/tack` `/tack/tools` 等 HTTP 200
10. （用户）浏览器实测 5 个子页加载正常 + 标签显示 "Tack"

## 三、兼容性影响

- 老书签 `/agent-workbench` → 404（用户已接受）
- 后端无变化
- 数据无变化
- 无新增依赖

## 四、回滚方案

单 commit 包含所有改动，回滚命令：

```bash
git revert <commit-hash>
```

如需手工回滚：
```bash
git mv 'web/app/src/app/(dashboard)/tack' \
       'web/app/src/app/(dashboard)/agent-workbench'
# 反向替换字面
```

## 五、验证方案

### 5.1 自动验证

| 项 | 命令 | 期望 |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | exit 0 |
| 单测 | `npx vitest run` | 全部通过 |
| 残留检查 | `grep -rIn "agent-workbench" web/app/src` | 仅 docs/change 之外为空 |
| 残留检查 | `grep -rIn "'workbench\." web/app/src` | 空 |
| 残留检查 | `grep -rIn "home\.module\.agent\.\|home\.nav\.agent\|layout\.agentWorkbench" web/app/src` | 空 |

### 5.2 部署验证

| 项 | 命令 | 期望 |
|---|---|---|
| 前端容器健康 | `docker compose ps frontend` | running |
| 首页 | `curl -sI http://localhost:3000/` | 200 |
| Tack | `curl -sI http://localhost:3000/tack` | 200 |
| Tack 子页 | `curl -sI http://localhost:3000/tack/tools` | 200 |
| 旧路径 404 | `curl -sI http://localhost:3000/agent-workbench` | 404 |

### 5.3 浏览器症状级

由用户在 `http://192.168.67.3:3000` 浏览器实测：
- 侧边栏显示 "Tack" 而非 "Agents"
- 点击进入 `/tack`，5 个 Tab 名字、子页内容正常加载
- 首页卡片显示 "Tack"

## 六、风险与缓解

| 风险 | 缓解 |
|---|---|
| 替换遗漏 | `grep` 残留检查 + `tsc` 类型检查兜底（`t('tack.xxx')` 调用如果还指 `workbench.xxx` 也不会报错——i18n 是 string key，靠 grep 把关） |
| i18n 键 typo | 用 Edit 的 `replace_all` 做整文件批量替换，机械错误率最低 |
| 历史 docs/change 误改 | 仅在 `web/app/src` 下做替换，docs/change/ 不在范围 |
