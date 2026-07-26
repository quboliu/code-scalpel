# 02 现状分析：Kimi K3 全页面 UI/UX 实施

- **task-id**：202607192147-kimi-uiux-implementation

## Git 与规格基线

- 专用分支已从干净且与远端同步的 `main@1e61a82a0959e99349fcc75ad23395fdf8ce41a6` 创建。
- 创建时 `main`、`origin/main` 与新分支 HEAD 完全一致，目标分支本地/远端此前均不存在。
- 权威评审规格已审计通过：41 个物理 `page.tsx` = 41 个 route template，其中 38 个完整 UI、3 个 redirect；另含 D1—D5 与 E1—E11。
- 实施路线为 T1—T9：T1/T2 为 P0，T3—T7 为 P1，T8/T9 为 P2；全覆盖映射中每个 P/D/E 至少归属一个切片。

## 前端工程状态

- Next.js 14.2.35 App Router，正式服务容器内监听 `3000`。
- 完整门禁为 `npm run gate`：lint、typecheck、OpenAPI drift、Vitest、production build，以及按路径条件触发的 Studio ST smoke。
- Studio 改动的交付验收另需执行全量 `npm run test:st`。
- Dockerfile 为 Node 22 Alpine 多阶段 standalone 构建；运行时由 `docker-entrypoint.sh` 注入 `public/__cs-config.js`。

## 当前部署

- Compose project：`code-scalpel`。
- Compose file：本仓 `docker-compose.yml`。
- 正式容器：`codescalpel-frontend`。
- 当前 image tag：`code-scalpel:latest`。
- 当前不可变 image ID：`sha256:917db9ad93e2c91f28022d6ebf57525971b25690da1fc40aff91e03736f41231`；RepoDigest 指向同一 digest，镜像创建于 2026-07-16 23:55:26 EDT，大小 113655401 bytes。
- 当前容器 ID：`3650e7b14c568ab56f05933eed95bb8ac7062125e85d6e7e36c7b5094adfad13`；勘验时 running、restart count 0。
- 端口映射：宿主 `3000` → 容器 `3000`。
- 同项目 draw.io 容器：`codescalpel-frontend-drawio`；部署时不得无故重建。
- 边缘入口另由 `codescalpel-edge` 暴露 `:8000`，最终需同时验证直连与边缘路径。

## 当前缺口

- Kimi 共识 session 已完成并封存；实施计划为 63 个原子批次，Codex 机器对账已确认 41P、5D、11E 与批次 ID 算术闭合。产品代码尚未修改。
- 旧镜像 image ID 已冻结；不可变 rollback tag 尚待 cutover 前创建，新镜像 tag 尚待构建阶段确定。
- 所有页面的可用真实数据实例、鉴权状态和浏览器验收 fixture 尚待在不写生产数据的前提下盘点。
