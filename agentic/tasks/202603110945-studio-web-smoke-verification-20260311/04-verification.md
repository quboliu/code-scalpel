# 202603110945-studio-web-smoke-verification-20260311 验证说明

## 构建/编译检查

- 本次未修改前后端代码，未执行额外构建。
- 验证重点为前端页面运行态与浏览器内真实渲染。

## 单元测试

- 本次未新增单元测试。

## 集成测试

- 未引入新的前端自动化测试框架。
- 采用 Chromium 无头浏览器 + DevTools 协议执行页面级冒烟。

## 核心场景冒烟验证

已完成，覆盖以下页面路径：

1. 打开 `/login`
2. 使用预填管理员账号提交登录表单
3. 从 `/projects` 站内点击进入项目页
4. 从项目页站内点击进入 `/projects/96eab938-68c1-464a-a415-389cb6777742/studio`
5. 校验 Studio 总览 DOM
6. 切换到“报告”标签，校验 report / evidence / data sources 展示
7. 切换到“活动”标签，校验 feedback / revision 表单展示

另外补做了一个深链接试验：

- 在已登录会话下使用整页硬导航打开项目深链接，页面被重定向回 `/login`
- 该现象在站内点击导航路径下未复现

## 部署步骤记录

- 复用当前本地服务：
  - `codescalpel-frontend`
  - `codescalpel-server`
  - `codescalpel-generation-worker`
  - `codescalpel-postgres`
  - `codescalpel-minio`
  - `codescalpel-neo4j`
- 使用系统 Chromium：
  - `/usr/bin/chromium`
- 使用临时目录：
  - `.tmp/studio-smoke/chrome`

## 实际验证结果记录

### 1. 登录与站内导航

- 登录表单提交成功，浏览器进入 `http://localhost:3000/projects`
- 从项目列表站内点击进入项目页成功：
  - `http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742`
- 再从侧边栏站内点击进入 Studio 成功：
  - `http://localhost:3000/projects/96eab938-68c1-464a-a415-389cb6777742/studio`

### 2. Studio 总览页渲染

页面 DOM 中已确认出现以下关键内容：

- `知识生成工作台`
- `Workspace Verification Template`
- 项目名 `go-master-cli-reset-e2e-20260311-1321`
- `最近运行`
- `模板预览`
- `修订链路`
- `执行步骤快照`
- `v2`
- `2 个版本`

同时，页面展示了前一轮 API 验证写入的数据：

- 最近两次 generation runs
- 当前选中 artifact 为 `v2`
- lineage 位置 `2/2`
- artifact 父产物 id
- workflow step 明细

### 3. 报告标签页

切换到“报告”标签后，页面成功展示：

- `报告生成时间`
- `报告文件名`
- `证据覆盖`
- `使用的数据源`
- `报告正文`

报告正文中可见真实数据：

- artifact id `e62630e1-00ee-4fab-8961-54200df4dd8a`
- parent artifact id `0505b886-6c36-4876-bf0d-54543711766c`
- `Retrieved Source Evidence`
- `Revision Parent Artifact`
- 证据文件 `src/cmd/cgo/internal/test/callback.go`

### 4. 活动标签页

切换到“活动”标签后，页面成功展示：

- `最近反馈`
- `产物反馈`
- `反馈类型`
- `评分`
- `反馈说明`
- `提交反馈`
- `创建修订`
- `创建修订运行`

当前默认选中的是 `v2`，因此页面显示“这个产物还没有反馈”，与 API 结果一致。

### 5. 验证产物

已保存页面抓取结果：

- `.tmp/studio-smoke/studio-overview.html`
- `.tmp/studio-smoke/studio-activity-v1.html`
- `.tmp/studio-smoke/studio-page.html`

## 风险与替代验证

- 若无头浏览器无法稳定操控登录态，则退回到页面路由访问 + API 联动验证
- 当前确认一个前端风险：
  - 已登录会话下，如果使用整页硬导航直接访问项目深链接，页面会回到 `/login`
  - 这提示 dashboard 鉴权守卫在冷加载场景可能存在竞态
