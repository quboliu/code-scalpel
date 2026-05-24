# 现状分析：202603112302-studio-artifact-actions-smoke-20260311

## 当前功能实现位置

### 1. smoke 脚本

- `scripts/studio-browser-smoke.mjs`

当前脚本能力：

- 启动 headless Chromium
- 通过 DevTools Protocol 驱动页面
- 验证未登录深链接跳转
- 登录后进入 `/projects/:id/studio`
- 打开 run 详情页并检查文案
- 打开 artifact 详情页并检查文案

### 2. artifact 详情页

- `web/app/src/app/(dashboard)/projects/[id]/studio/artifacts/[artifactId]/page.tsx`

当前页面已实现的关键动作：

- 下载产物
- 下载报告
- 提交反馈
- 创建修订

成功后都会设置 `actionNotice`：

- `studio.downloadArtifactSuccess`
- `studio.downloadReportSuccess`
- `studio.feedbackSuccess`
- `studio.revisionSuccess`

### 3. i18n 文案来源

- `web/app/src/lib/i18n.tsx`

中文成功文案分别为：

- `已开始下载产物。`
- `已开始下载生成报告。`
- `产物反馈已提交。`
- `修订运行已创建。`

## 关键代码路径

### 1. artifact 下载

artifact detail page -> `api.artifacts.download()` / `api.artifacts.downloadReport()` -> `fetchApiBlob()` -> `triggerBrowserDownload()`

### 2. feedback 提交

artifact detail page -> `api.artifacts.createFeedback()` -> 成功后刷新 feedback query 并展示成功提示

### 3. revision 提交

artifact detail page -> `api.artifacts.createRevision()` -> 成功后刷新 artifacts query 并展示成功提示

## 数据流 / 调用链

### 1. smoke 脚本当前调用链

Chromium -> DevTools Protocol -> 页面导航 / 文本检查 -> 输出 `studio-smoke-result.json`

### 2. 关键缺口

当前脚本对 artifact 详情页只做“静态存在性检查”，没有：

- 切到 `activity` 标签
- 填写 feedback comment
- 提交 feedback
- 填写 revision comment
- 提交 revision
- 点击下载产物/下载报告并检查页面反馈

## 已知问题

### 1. 现有脚本缺少通用表单和元素操作能力

脚本目前只有：

- `fillInputByLabel`
- `clickButton`
- `evaluate`

还缺少：

- textarea 填充
- tab 切换
- 更通用的文本匹配点击
- 等待页面文本变化

### 2. 下载结果难以直接以文件存在作为证据

由于当前 Chromium 是通过 `--headless=new` + DevTools 协议启动，下载目录与浏览器下载行为没有现成封装，直接校验本地下载文件可能不稳定。

### 3. revision 会改变测试数据

每次 smoke 创建 revision 后，项目对应的 artifact/run 数量会增加，因此脚本必须采用“成功提示出现”或“页面仍可正常响应”的方式做断言，不能依赖固定数量。

## 与本次需求相关的模块、接口、配置

### 模块

- `scripts/studio-browser-smoke.mjs`
- `web/app/src/app/(dashboard)/projects/[id]/studio/artifacts/[artifactId]/page.tsx`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`

### 配置

- `STUDIO_SMOKE_BASE_URL`
- `STUDIO_SMOKE_PROJECT_ID`
- `STUDIO_SMOKE_EMAIL`
- `STUDIO_SMOKE_PASSWORD`
- `STUDIO_SMOKE_BROWSER_PORT`
- `STUDIO_SMOKE_CHROMIUM_BIN`

## 可能受影响的上下游

- 上游：本地登录账号、目标项目、artifact 测试数据
- 下游：后续 Studio 重构、artifact 详情页交互回归、发布前 smoke 验收

## 现状结论

当前 smoke 已具备很好的基线，但还停留在“页面级可达”。本次最合适的增强方式是在不改业务代码的前提下，把 artifact 详情页动作级验证补进去，让 smoke 从“看得到页面”升级为“关键交互真能跑通”。
