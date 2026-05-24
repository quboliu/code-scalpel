# 04 部署与验证 — 修复 `/diagram-sets` 列表只显 60/147

## 文档信息

- Task ID: 202605181145-fix-diagram-sets-list-empty
- 需求标题: 修复 `/diagram-sets` 页面只显示 60 条
- 日期: 2026-05-18
- 执行人: drawing-agent
- 部署环境: 本机 drawv3-smoke compose（postgres 5533 / server 8280 / frontend 3200）

## 1. 构建 / 编译

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend
# → 全部成功；image code-scalpel-server:drawv3 / code-scalpel:drawv3 已重建
```

## 2. 部署步骤

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend
# → drawv3-server / drawv3-frontend Started
```

server 启动后通过 `/api/v1/auth/login` 探活，frontend 通过 `/` 探活，均成功。

## 3. 验证矩阵

| 编号 | 验收项 | 验证手段 | 实际结果 | 通过 |
| --- | --- | --- | --- | --- |
| AC-1 | API 上限生效 | `curl ?page_size=200` | `total=147 / items.length=147 / page_size=200` | 是 |
| AC-2 | UI 渲染全部 | puppeteer 截 DOM `main .grid` 子元素数 | `cards=147 / totalText=147` | 是 |
| AC-3 | UI smoke 不回归 | `node scripts/draw-v3-ui-smoke.mjs` | 31 pass · 0 fail · 31 total | 是 |
| AC-4 | SaveAs smoke 不回归 | `node scripts/draw-v3-saveas-smoke.mjs` | 8 pass · 0 fail · 8 total | 是 |
| AC-5 | 修前修后截屏对比 | before.png / after.png | 修前 60 张 + 7 个 tag；修后 147 张 + 17 个 tag | 是 |

## 4. 症状级证据

### 4.1 修前（before.png）

- puppeteer DOM 探测：
  - `main .grid` 子元素数 = **60**
  - header 文本「**147 条**」
  - apiCalls: `GET /api/v1/diagrams?page_size=60` → `total:147 / itemsLen:60`
  - TagFilter 显示 7 个 tag（来自 60 条样本聚合）

### 4.2 修后（after.png）

- puppeteer DOM 探测：
  - `main .grid` 子元素数 = **147**
  - header 文本「**147 条**」
  - apiCalls: `GET /api/v1/diagrams?page_size=200` → `total:147 / itemsLen:147`
  - TagFilter 显示 17 个 tag（来自全部 147 条聚合，含 graphviz、basic、sequence、flow 等之前被切掉的 tag）

### 4.3 调试纪律记账

> 我之前以为根因是「sourceKind 默认值过滤掉 builtin」，证据是 / 不存在 —— select.value='' 已是「全部」。
>
> 真正根因是 **前端默认 `pageSize=60` + 无分页 UI**，导致 60/147 的窗口被定死；同时后端 `service.go` 100 上限也偏小。

## 5. 实际验证结果记录

- AC-1/2/3/4/5 全部通过
- 无 pageError / consoleError
- 镜像 rebuild + 重启 ~2 分钟内完成；服务无 panic

## 6. 备注

- 本次未涉及数据迁移、配置变更；如需回滚直接 `git revert <commit>` 后重建镜像
- 真正的分页 UI / 虚拟滚动列入 P5-γ 待办
