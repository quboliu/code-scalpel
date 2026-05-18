# 04 部署与验证 — Draw V3 死代码清理

## 文档信息

- Task ID: `202605180740-draw-dead-code-cleanup`
- 日期: 2026-05-18
- 环境: `drawv3-smoke` docker compose（frontend:3200 / server:8280 / postgres:5533 / plantuml internal）

## 一、构建/编译检查

### tsc 类型检查

```bash
cd web/app && npx tsc --noEmit
```

结果：5 个错误，**全部为预存在**（codesets/graph 模块 import 失败），与本任务零相关：

```
src/__tests__/lib/graph-types.test.ts(14,8): error TS2307: Cannot find module '@/app/(dashboard)/codesets/[id]/graph/_lib/types'
src/__tests__/lib/lod-policy.test.ts(4,8): ...
src/__tests__/lib/lod-policy.test.ts(5,29): ...
src/__tests__/lib/world-layout.test.ts(2,36): ...
src/__tests__/lib/world-layout.test.ts(3,37): ...
```

判定：本任务 **未引入任何新的 tsc 错误**。

### Next 生产 build

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build frontend
```

结果：`Image code-scalpel:drawv3 Built`（111s，含 next build + 静态导出），无失败。

## 二、grep 全局残留检查

```bash
cd web/app && grep -rn "LeftPanel\|CenterPanel\|ProjectSidebar\|DiagramLibraryPanel" src/
```

结果：**零命中**。验收项 B2 + B6 通过。

## 三、部署步骤

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build frontend
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d
until curl -sf http://localhost:3200/draw > /dev/null && \
      curl -sf http://localhost:8280/health > /dev/null; do sleep 2; done
```

容器状态：`drawv3-frontend / drawv3-server / drawv3-plantuml / drawv3-postgres` 均 Started。

## 四、接口冒烟

| 项 | 命令 | 结果 |
| --- | --- | --- |
| frontend `/draw` | `curl -sf http://localhost:3200/draw` | ✅ 200 |
| server `/health` | `curl -sf http://localhost:8280/health` | ✅ 200 |
| frontend `/diagram-sets` | 经 puppeteer 间接访问 | ✅ |

## 五、症状级 puppeteer smoke 回归

```bash
node scripts/draw-v3-ui-smoke.mjs
```

**结果：31 pass · 0 fail · 31 total** —— 与 V3 任务收口时基线一致，**零退化**。

明细：

| 区域 | 项数 | 通过 |
| --- | --- | --- |
| 启动 + 登录 + /draw 加载 + 两栏布局 | 3 | 3 |
| 6 引擎切换（mermaid / plantuml / graphviz / d2 / excalidraw / drawio）+ 模板插入 + 渲染产物 + 专项断言 | 24 | 24 |
| Source 浮窗 toggle | 2 | 2 |
| dark mode 切换 | 2 | 2 |

关键专项断言：

- Excalidraw ToolIcon `{w:16,h:16}` —— 未回归 588px bug
- PlantUML viewBox `0 0 24 24`、preserveAspectRatio != "none" —— normalizeSvg 仍生效
- DrawIo iframe `{w:978,h:704}` —— 未回归 0 高度 bug

## 六、回滚预案验证

虽未实际执行，但回滚路径已在 03-design.md §五 明确：

```bash
git revert <本任务 commit-sha>  # 单 commit 即可恢复
```

## 七、验收矩阵

| 验收项 | 结果 |
| --- | --- |
| **B1** 4 文件物理消失 | ✅ git rm 成功 |
| **B2** grep 全局零 import | ✅ |
| **B3** tsc 无新增错误 | ✅ |
| **B4** smoke 31/31 全绿 | ✅ |
| **B5** /draw + /diagram-sets 仍 200 | ✅ |
| **B6** 注释残骸已清理 | ✅ |
| **B7** 5 份文档 + commit + push | ⏳ 闭环阶段完成 |
