# 05 交付总结与闭环

- **task-id**：202607051645-runtime-config-injection
- **状态**：已闭环（评审红线 R4 清账，A4 完成；附带清 A7 记账的 node:18 EOL 债）

## 变更说明

1. **运行时配置注入**：新增 `src/lib/runtime-config.ts`（浏览器读 `window.__CS_RUNTIME_CONFIG__`，SSR 读运行时 env）+ `public/__cs-config.js`（容器 entrypoint 按 `CS_API_URL`/`CS_HOCUSPOCUS_URL` 生成，JSON 转义）+ 根 layout 同步 script + `headers()` no-store；
2. **api.ts 根治**：删构建期内联 `RAW_API_BASE` 与 loopback hostname 改写 workaround，`resolveApiBase()` 导出名不变、实现改为运行时读取（外部 79 个调用点零改动）；`use-space-collab` 的 Hocuspocus URL 同治；
3. **口令四链全断**：登录页源码 fallback（`Admin123456!` 硬编码）、Dockerfile ARG/ENV、compose build args、`.env.example` 全部删除，autofill 移除（demoHint 文案保留）；
4. **镜像**：`Dockerfile` 与 `Dockerfile.cached` 三阶段全部 node:18-alpine（EOL）→ **node:22-alpine**（与 CI/vitest 对齐），NEXT_PUBLIC_* 构建参数清零，接 entrypoint；
5. `next.config.js` env 内联块删除。

## 验证结论（详见 04）

同镜像双环境切换、no-store、口令零命中、533 测试全绿、docker build 成功——R4「镜像不可跨环境复用 + 口令进 bundle」两项主张均被运行产物级证据证伪成历史。

## 风险与回滚（P 级）

- 旧部署脚本若仍传 NEXT_PUBLIC_* build args：docker 仅告警未定义 ARG，不失败；本仓与 backend 仓引用点已核清零；
- 浏览器缓存旧 bundle 的用户：bundle 里已无地址常量，首次加载 `__cs-config.js`（no-store）即取新值；
- 回滚：revert 单 commit + 重建镜像；无数据变更。

## 遗留交接

| 项 | 去向 |
| --- | --- |
| `NEXT_PUBLIC_ENABLED/DISABLED_MODULES` 模块开关仍构建期 | 后续（platform/modules 已有 runtime-registry 雏形） |
| 前端容器 runner 无 USER（root 运行，先于本任务存在） | A5 遗留同批：安全加固后续切片 |
| npm 13 high 漏洞清账 | 独立依赖升级任务（node 22 基座已就位） |
