# 03 方案设计 — Draw V3 死代码清理

## 文档信息

- Task ID: `202605180740-draw-dead-code-cleanup`
- 日期: 2026-05-18

## 一、候选方案对比

| 方案 | 优点 | 缺点 | 决策 |
| --- | --- | --- | --- |
| A. `git rm` 物理删除 + 顺手清理注释 | 干净彻底；git log 留痕；下次重构无歧义 | 需做完整 smoke 回归 | ✅ 采用 |
| B. 加 `// @deprecated` 注释保留 | 改动小；保留示例代码 | 死代码继续污染 grep 结果；下次仍要决定删 | ❌ 拒绝（V3 已是新基线，无人需要回头看旧三栏）|
| C. 整体迁到 `_legacy/` 子目录 | 视觉上「隔离」 | 仍占文件树；构建仍包含；隔靴搔痒 | ❌ 拒绝 |
| D. 引入 knip/unimported 工具自动检测 | 一劳永逸；可纳入 CI | 配置 + 误报排查需独立任务 | ❌ 当前任务范围外，留独立任务 |

**选定方案 A**。

## 二、变更点清单

### 物理删除 4 文件

```bash
git rm "web/app/src/app/(dashboard)/draw/components/layout/LeftPanel.tsx"
git rm "web/app/src/app/(dashboard)/draw/components/layout/CenterPanel.tsx"
git rm "web/app/src/app/(dashboard)/draw/components/ProjectSidebar.tsx"
git rm "web/app/src/app/(dashboard)/draw/components/library/DiagramLibraryPanel.tsx"
```

### 注释清理 2 处

详见 02-current-state.md §四，用 Edit 工具替换。

## 三、接口/数据结构/配置变更

- ❌ 无接口变更
- ❌ 无数据结构变更
- ❌ 无配置变更
- ❌ 无依赖变更

## 四、兼容性影响

- 前端构建：删除后 tsc 应仍干净（已 grep 确认无 import）
- 运行时：DrawShell 不变，所有用户可见功能不变
- 历史 commit：任何 V3 之前的 commit checkout 时仍能 build（git 文件级回滚）

## 五、回滚方案

如果 smoke 回归出现退化：

```bash
git revert <本任务的 commit-sha>
```

单 commit 内全部改动可一键回滚。

如果只想恢复某一个文件，从历史 commit 拉回来即可：

```bash
git checkout <prev-sha> -- "web/app/src/app/(dashboard)/draw/components/layout/LeftPanel.tsx"
```

## 六、验证方案

参照本任务 01-requirements.md §七 B1-B7 全部验证。具体步骤：

1. `git rm` 4 文件 + Edit 2 处注释
2. 在 `web/app/` 下 `npm run build`（或在 docker 内 build frontend image），观察 tsc 输出
3. `docker compose -p drawv3-smoke ... build frontend && up -d frontend` 重 build + 重启
4. `curl http://localhost:3200/draw` → 200
5. `curl http://localhost:3200/diagram-sets` → 200
6. `node scripts/draw-v3-ui-smoke.mjs` → 期望 31/31 全绿
7. 最终 grep 仓库无残留：
   ```bash
   cd web/app && grep -rn "DiagramLibraryPanel\|LeftPanel\|CenterPanel\|ProjectSidebar" src/
   ```
   仅允许命中：组件内部对 React `Panel`/通用名词的使用（不应有这些精确串）

## 七、commit 拆分计划

单 commit 即可（纯删除 + 注释微调，不需要拆）：

```
refactor(draw): 清理 V3 重构遗留死代码（4 文件 ~447 行）

- 删除 LeftPanel / CenterPanel（旧三栏布局）
- 删除 ProjectSidebar / DiagramLibraryPanel（旧左栏内嵌组件，活代码不引用）
- 顺手清理 2 处指向死文件的注释残骸（diagram-sets/page.tsx、library/DiagramCard.tsx）
- 通过 puppeteer smoke 31/31 全绿回归

task: 202605180740-draw-dead-code-cleanup
```
