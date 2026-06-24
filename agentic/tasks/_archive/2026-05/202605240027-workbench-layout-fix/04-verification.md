# 04 - 部署与验证

- Task ID: 202605240027-workbench-layout-fix
- 日期：2026-05-24

## 1. 代码静态校验

- 命令：`rm -rf '.next/types/app/(dashboard)/workbench' && npx tsc --noEmit`
- 位置：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app`
- 结果：✅ 通过（Exit code 0）

## 2. 单元/集成测试

- 命令：`npx vitest run`
- 位置：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app`
- 结果：✅ 通过，`12` 个测试文件、`81` 个用例全部通过

## 3. 国际化键引用检查

- 命令：`grep -RIn "workbench\.tabOverview\|workbench\.tabDraw\|workbench\.tabDoc\|workbench\.tabCode" web/app/src`
- 结果：✅ 通过。结果仅命中 `web/app/src/lib/i18n.tsx` 两语言块，`web/app/src/app/(dashboard)/workbench/layout.tsx` 已不再引用该键。

## 4. 前端镜像重建

- 命令：`cd deployments && docker compose up -d --build frontend`
- 结果：❌ 失败，原因：无权限访问 Docker daemon（`permission denied while trying to connect to the Docker daemon socket`）。

## 5. 运行时接口验收

- 命令：对 `/`, `/workbench`, `/workbench/draw`, `/workbench/doc`, `/workbench/code`, `/draw` 逐条 curl 观察状态码。
- 结果：❌ 未完成。当前环境无前端运行实例，所有路径返回 `000`（连接失败），未能拿到 `5×200 + 1×404`。

## 6. HTML 残留检查

- 命令：`curl -s http://localhost:3000/workbench/draw`
- 结果：❌ 未完成。当前环境未返回页面内容（连接失败），未触达 HTML 内容验证。

## 备注

- 本任务的前端服务运行级验证依赖部署能力受限；codex 沙箱内 Docker 权限拒。

## claude 接手验证（2026-05-24 00:36）

### 4'. docker rebuild

- 命令：`cd deployments && docker compose up -d --build frontend`
- 结果：✅ Container `codescalpel-frontend Started`

### 5'. 运行时路由矩阵

```
200  /
200  /workbench
200  /workbench/draw
200  /workbench/doc
200  /workbench/code
404  /draw
```

✅ 5×200 + 1×404 全部命中预期。

### 6'. HTML 残留检查

- 命令：`curl -s http://localhost:3000/workbench/draw | grep -c 'workbench.tabOverview\|Overview\|tabDraw'`
- 结果：✅ 0 命中，Tab 顶栏已彻底消失

### 待用户浏览器症状级验证

- [ ] `/workbench/draw` 顶部 nav 下方**无** Tab 顶栏（应直接是 DrawShell 的 TopToolbar）
- [ ] DrawShell 画布撑满 `100vh - navbar`，**无**底部大片空白
- [ ] `/workbench` 总览页 3 张卡片仍可见可点
- [ ] `/workbench/doc`、`/workbench/code` 占位页可访问
- [ ] DrawShell 业务功能（AIChat 流式、Save、Export、引擎切换、hash 加载图集）无回归
