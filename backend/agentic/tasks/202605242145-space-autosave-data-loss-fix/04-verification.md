# 部署与验证

## 文档信息

- Task ID: 202605242145-space-autosave-data-loss-fix
- 日期: 2026-05-24
- 部署目标: deployments/docker-compose.yml 本地全栈

## 构建检查

- `docker compose up -d --build frontend` ✅ 后台任务 `bk2y89ml4` 退出码 0
- 旧容器停止，新容器 `codescalpel-frontend` Started

## 单元/集成测试

- `npx vitest run src/__tests__/space/` ✅ **25/25 通过**（包含 markdown-live-render、markdown-roundtrip 等覆盖 Live editor 与 CSV/Tree 的现有套件）
- 未新增测试：本轮修复的关键路径是"React Query + Plate 异步 mount 时序 + auto-save effect cleanup"，可信的 vitest 复现需要 mock React Query 异步状态 + Plate 0.48 mount-once 行为，且要模拟 800ms onChange debounce + 1500ms auto-save timer，工程成本远高于"在真实浏览器里 puppeteer 验证 size 不再变 0"

## 症状级验证（关键证据）

按 CLAUDE.md 调试纪律，必须验证"用户症状已消失"，不能只看构建/单测。

### 验证 1：默认 Live 模式不再空白 + auto-save 不再误触发

工具：`puppeteer-core` + `chromium`（headless）

脚本：`/tmp/puppeteer_check/space_smoke.mjs`

流程：
1. 注入 JWT 到 localStorage
2. 打开 `/codesets/<pid>/space`，等 networkidle
3. 等 5 秒（远超 1.5s auto-save 窗口）
4. 抓 HTML + 重新 GET /space/content

结果：

```
==== state BEFORE browser visit ====
{ size: 11299, version: 11 }
navigate to space...
arrived
html len: 177159 has placeholder: false has "Gin": true
==== state 5s AFTER browser visit ====
{ size: 11299, version: 11 }
```

- ✅ `has placeholder: false` — Plate 不再显示 `开始编写...`
- ✅ `has "Gin": true` — 真实 markdown 内容渲染到 HTML（profile-card.md 以 `# Gin Web Framework` 开头）
- ✅ 5 秒后 server 状态 `version_no=11` 未变 — **auto-save 不再误触发覆盖**

### 验证 2：用户编辑路径 save 仍正常

脚本：`/tmp/puppeteer_check/space_edit_smoke.mjs`

流程：
1. 同上注入 token + 导航
2. 等 3 秒让 Plate hydrate
3. focus `.plate-editor[contenteditable]`，键盘输入 `ZZZ-smoke-`
4. 等 3.5 秒（≥ 800ms onChange + 1500ms auto-save）
5. 重新 GET /space/content

结果：

```
==== BEFORE ==== { size: 11299, version: 11, head: '# Gin Web Framework ...' }
focused editor: true
==== AFTER 3.5s ==== { size: 11309, version: 12, head: '# ZZZ-smoke-Gin Web Framework ...' }
```

- ✅ size 从 11299 → 11309（+10 字节 = 10 个 ASCII 字符）
- ✅ version 11 → 12（auto-save 正常工作）
- ✅ 内容头部正确：`# Gin` → `# ZZZ-smoke-Gin`，输入正确插入文档开头

### 验证 3：数据恢复

```sql
SELECT version_no, size_bytes, length(content_text) FROM project_space_revisions
WHERE item_id = '1f043223-bff5-498a-bd36-d7da16e5bc7c'
ORDER BY version_no DESC LIMIT 5;
```

```
13 | 11299 | 6651  ← 烟测回滚后的干净版本
12 | 11309 | 6661  ← 烟测中加 "ZZZ-smoke-" 字样
11 | 11299 | 6651  ← 第一次恢复（PUT 之前 v10=0）
10 |     0 |    0  ← bug 制造的空版本
 9 | 11299 | 6651  ← 原始内容
```

- ✅ v11 / v13 字节数 11299 = 原始 v9 字节数
- ✅ 内容字符数 6651 完全匹配
- ✅ v10 历史记录保留（用于审计/取证）

## 部署步骤记录

1. `docker compose up -d --build frontend` —— 重新构建 + 重启前端
2. `curl PUT /api/v1/.../space/content?path=profile-card.md` 带 v9 内容 + `base_revision_id=v10` —— 创建 v11
3. 浏览器烟测验证 v11 size 不被刷成 0
4. 编辑器烟测验证 user-save 仍工作（创建 v12）
5. `curl PUT` 再次恢复（base_rev=v12） —— 创建 v13 干净版本

## 无法完成的部分

- `npx tsc --noEmit` 全仓有不相关的报错（observability mock 类型问题，文件 `src/__tests__/tasks/services-i18n.test.tsx`，与本次改动无任何关联），跳过未修复
- 没有跑后端 P 级强化（拒绝空覆盖），本轮范围之外
- 没有审计其他被反复打开的 markdown 文件是否同样被刷空 —— 用户只报告 profile-card.md 问题，本轮聚焦此项；可作为后续清理任务

## 风险残留

- Plate remount 在 `path::revisionId` 切换时会丢掉用户未 save 的输入。此 race 实际窗口很小（save mutation 完成 → query invalidate → 新 revision 落到 contentData → 用户输入完全停止 → useEffect 跳过 hydration），但理论存在。
- 多用户协作场景（M2 Hocuspocus 协同）下，revisionId 变化可能更频繁，需要后续观察
