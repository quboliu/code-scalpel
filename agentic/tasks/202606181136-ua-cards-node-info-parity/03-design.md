# 方案设计

## 候选方案

### 方案 A：直接移植 UA `NodeInfo.tsx`

优点：

- 外观和结构最接近 UA。

缺点：

- UA 依赖 Zustand store、`GraphNode`、knowledge/domain meta、Tailwind class，与本地 Next/CSS module/GeoJSON 模型不匹配。
- 会引入大量适配层，长期维护成本高。

### 方案 B：在现有 InfoPanel 上做 UA 语义对齐

优点：

- 复用当前 Cards 模型、locale、CSS module、侧栏和打开源码流程。
- 变更集中，风险可控。
- 更适合 Code Scalpel 的 package/file/symbol 语义。

缺点：

- 与 UA 源码不是逐行一致，但交互语义一致。

## 最终方案

采用方案 B。

## 实施切片

1. 补齐 InfoPanel 组件测试：覆盖无选中、package、file、symbol 三类关键详情。
2. 抽出详情辅助函数：子项列表、连接列表、源码位置/行号展示，保持函数可测。
3. 升级 `NodeIdentityCard`：增加 UA 风格的源码定位与可选操作区，不引入独立 focus 状态。
4. 升级 file / symbol 分支：
   - file：展示 “defined in this file” 子项，包含类型、名称、度数或 LOC 摘要。
   - symbol：展示源码路径和 line range，保留打开代码，一跳关系集中呈现。
5. 升级 package 分支：
   - 继续展示内聚性指标。
   - 文件子项列表补充符号数/LOC，保持可导航。
6. 补中文/英文文案与 CSS。
7. 运行测试、类型检查、构建、部署 3000 并做真实页面冒烟。

## 数据结构变更

不改后端接口，不改 Cards 模型结构。仅在组件层计算展示项。

## 兼容性

- 旧 `InfoPanel` props 不变。
- `onPick` / `onOpenCode` 行为不变。
- 当前学习模式、文件 tab、阅读轨迹不变。

## 回滚方案

- 如出现侧栏渲染异常，可回滚本任务提交；不涉及数据库或后端迁移。

## 验证方案

- 新增/更新组件测试。
- `npm run test -- <target tests>`
- `npx tsc --noEmit`
- `npm run build`
- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
- `curl` 验证 3000 Cards 路由。
- 必要时使用真实浏览器验证截图和 console。
