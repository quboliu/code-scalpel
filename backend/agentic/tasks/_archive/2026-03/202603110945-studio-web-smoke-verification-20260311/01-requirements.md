# 202603110945-studio-web-smoke-verification-20260311 需求分析

## 需求背景

前一轮已通过 API-first 方式验证知识生成工作台主链路可用，但尚未从 Studio 页面角度确认前端是否正确消费这些能力并展示关键状态。

## 目标

- 使用现有本地服务对 Studio 页面执行一轮真实页面级冒烟验证
- 确认页面可以展示模板、运行记录、artifact、report、feedback、revision、lineage 等核心信息
- 在可行情况下通过无头浏览器执行登录与页面抓取

## 非目标

- 不修改业务代码
- 不补充新的前端功能
- 不进行大规模 UI 视觉评审

## 输入输出

### 输入

- 本地运行中的 `frontend` 与 `server`
- 测试项目 `96eab938-68c1-464a-a415-389cb6777742`
- 已存在的模板、run、artifact、feedback、revision 数据

### 输出

- Studio 页面验证记录
- 页面级证据与结论

## 影响范围

- `web/app` Studio 页面运行态验证
- 本地浏览器会话与临时文件
- 变更文档目录

## 约束条件

- 所有落盘文档必须使用中文
- 不引入新的测试框架依赖
- 若无法进行浏览器自动化，必须说明阻塞并使用替代验证

## 风险点

- Web 登录使用 `localStorage` token，自动化比 cookie 场景更复杂
- 无头浏览器环境可能与真实桌面行为略有差异
- 页面文案可能受语言设置影响

## 验收标准

- 能够通过真实页面会话进入 Studio 页面
- 能确认页面展示项目、模板、runs、artifacts 等核心模块
- 能确认页面使用了 artifact content、report、feedback、lineage 等 API 数据
- 形成完整验证与闭环文档
