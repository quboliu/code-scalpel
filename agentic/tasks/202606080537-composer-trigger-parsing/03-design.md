# 方案设计

## 候选方案

### 方案 A：保持现状，仅补 UI 测试

- 做法：不抽 module，只在现有组件测试中模拟输入。
- 优点：改动最少。
- 缺点：触发规则仍藏在组件内，测试路径重，失败时不容易定位是解析、候选查询还是浮层渲染问题。

### 方案 B：抽出纯触发解析 module

- 做法：新增 `composerTriggers.ts`，暴露 `detectComposerTrigger` 与 `removeComposerTriggerFragment`。
- 优点：interface 小，implementation 集中；测试可直接覆盖文本与光标边界；React 组件只保留状态编排与 DOM focus。
- 缺点：新增一个 module，需要控制命名，避免被误解为包含候选查询或业务解析。

### 方案 C：抽出完整 `useTrigger` hook

- 做法：把 `trigger` state、highlight clamp、keydown 部分一起放入 hook。
- 优点：可进一步缩短 `Composer.tsx`。
- 缺点：会把键盘导航、候选数量和触发解析绑在一起，interface 反而变宽；本切片风险偏大。

## 最终方案

采用方案 B。新建纯逻辑 module：

- `ComposerTrigger`：`@` 或 `/` 的触发状态。
- `detectComposerTrigger(text, caret)`：根据文本和光标返回触发状态或 `null`。
- `removeComposerTriggerFragment(value, trigger, caret)`：返回删除触发片段后的 `value` 和 `caret`。

`Composer.tsx` 继续负责 React 状态、DOM focus、候选确认、键盘事件；只把原本内联字符串规则替换成 helper 调用。

## 实施切片

1. 新增 `composerTriggers.ts` 与单元测试。
2. 修改 `Composer.tsx` 使用新 helper，删除本地 `Trigger` 类型和内联字符串规则。
3. 从 `index.ts` 导出需要复用的类型与函数。
4. 跑目标测试与构建。
5. 重建 `frontend` 容器，并在真实 `/workbench/doc` 验证 `@` / `/` 交互。

## 变更点

- `web/app/src/components/composer/composerTriggers.ts`
- `web/app/src/components/composer/Composer.tsx`
- `web/app/src/components/composer/index.ts`
- `web/app/src/__tests__/components/composer-triggers.test.ts`

## Interface 与数据结构

不新增后端接口，不改变现有 props 或请求响应。

新增前端内部 interface：

```ts
type ComposerTrigger =
    | { type: '@'; start: number; query: string }
    | { type: '/'; start: number; query: string }
    | null
```

## 兼容性

- 行首或空白后 `@` / `/` 才触发，保持现状。
- `foo@bar` 与 `a/b` 不触发，保持现状。
- 片段包含空白或 `,，。;；` 时关闭浮层，保持现状。
- 选择引用或命令后，触发片段从 textarea 删除，结构化引用或命令 chip 不进入正文，保持现状。

## 回滚方案

如发现触发行为回归，可回滚本任务 commit。由于不改数据结构、不改 API、不改部署脚本，回滚只影响前端代码和任务文档。

## 验证方案

- 单测：
  - `npm test -- src/__tests__/components/composer-triggers.test.ts ...`
- 构建：
  - `npm run build`
- 部署：
  - `docker compose -f deployments/docker-compose.yml up -d --build frontend`
- 服务检查：
  - `docker ps`
  - `curl -fsS -I http://localhost:3000`
  - `curl -fsS http://localhost:8080/health`
- 前端症状级验证：
  - 用 puppeteer 打开真实 `/workbench/doc`。
  - 输入 `@`，确认引用候选浮层可见。
  - 输入 `/`，确认命令候选浮层可见。
  - 收集 console error，要求为 0。
