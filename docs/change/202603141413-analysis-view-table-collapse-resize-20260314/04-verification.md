# 部署与验证

## 构建 / 编译检查

- 执行目录：`web/app`
- 执行命令：`npm run build`
- 结果：通过

## 单元测试

- 本次改动未涉及独立单元测试用例。
- 仓库当前目标页面未提供可直接复用的单元测试入口，本次以生产构建校验作为静态验证。

## 集成测试

- 未执行自动化集成测试。
- 原因：当前仓库未提供针对该分析视图折叠交互的现成自动化用例。

## 核心场景冒烟验证

### 已完成

- Next.js 生产构建通过，说明本次代码变更未引入类型错误、语法错误和构建时依赖问题。

### 待人工浏览器验证

1. 进入文件浏览器并切换到分析视图。
2. 保持图谱和表格同时展开，确认默认比例显示正常。
3. 首次点击表格折叠按钮，确认图谱立即扩展到除表格标题栏外的剩余空间。
4. 展开表格后再次折叠，确认行为稳定。
5. 先折叠图谱，再展开，再折叠表格，确认无回归。
6. 拖动分隔条改变比例后，再折叠表格，确认图谱仍能正确自适应。
7. 打开浏览器控制台，确认无 G6 resize 相关异常。

## 部署步骤记录

1. 执行命令：`docker compose -f deployments/docker-compose.yml up -d --build frontend`
2. Compose 结果：
   - `code-scalpel:latest` 重新构建成功
   - `codescalpel-frontend` 容器已重建并启动
   - 由于 `frontend` 依赖 `server`，`codescalpel-server` 也按 compose 流程重建并启动
3. 运行态检查：
   - `docker compose -f deployments/docker-compose.yml ps frontend server` 显示两者均为 `Up`
   - `docker logs --tail 60 codescalpel-frontend` 显示 Next.js `Ready`
   - `curl -I http://localhost:3000` 返回 `HTTP/1.1 200 OK`
4. 回归修复后再次执行：
   - 重新构建：`npm run build` 通过
   - 再次部署：`docker compose -f deployments/docker-compose.yml up -d --build frontend`
   - 探活：`curl -I http://localhost:3000/codesets` 返回 `HTTP/1.1 200 OK`

## 实际验证结果记录

| 验证项 | 结果 | 说明 |
| --- | --- | --- |
| 前端生产构建 | 通过 | `npm run build` 成功完成 |
| 类型检查 | 通过 | 包含在 Next.js build 流程内 |
| 前端服务重建 | 通过 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` |
| 前端服务可访问 | 通过 | `curl -I http://localhost:3000` 返回 `200 OK` |
| 回归热修复重建 | 通过 | 撤回 `ResizeObserver` 方案后再次完成构建与部署 |
| 折叠交互浏览器验证 | 待执行 | 需在真实浏览器中验证首折叠场景与控制台表现 |

## 风险与替代验证说明

- 由于未进行浏览器实操，当前仍有小概率存在仅在真实 DOM 动画时序下才暴露的问题。
- 作为替代，本次通过容器级 `ResizeObserver` 加安全 `setSize` 防护，已经覆盖代码层面最可能的失效路径。
