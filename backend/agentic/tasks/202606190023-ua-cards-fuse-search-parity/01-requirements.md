# 需求分析

## 背景

Cards 视图目标是完整对标 Understand Anything dashboard。对照 UA 源码后发现，UA 原生搜索引擎使用 `fuse.js`，按 `name`、`tags`、`summary`、`languageNotes` 加权检索，并支持多 token OR 查询。当前 Cards 的 fuzzy 搜索仍是手写 `includes` 匹配，能处理直接包含，但不能覆盖 UA 的拼写容错和字段权重。

## 目标

- 将 Cards 的 fuzzy 搜索升级为 UA 风格的 Fuse.js 加权模糊搜索。
- 支持类似 `auth contrl`、`retriever prompt` 这种多 token 查询，不要求所有 token 连续出现。
- 搜索结果继续输出现有 `CardsSearchResult`，不改变搜索 UI 和 reveal 流程。
- 保留现有 semantic 搜索模式，继续使用图谱关系、包文件上下文和符号关联加权。

## 非目标

- 不改搜索框样式、键盘导航和外部点击关闭逻辑。
- 不移除 semantic 模式。
- 不引入后端搜索服务。

## 用户故事

用户在 Cards 视图输入不完整或略有拼写误差的函数、文件、包名时，仍能像 UA 原生 dashboard 一样获得合理候选，并按名称/标签/摘要等信号排序。

## 输入输出

- 输入：搜索 query、Cards graph model、搜索模式。
- 输出：搜索命中节点集合和搜索候选列表。

## 影响范围

- `web/app/package.json`
- `web/app/package-lock.json`
- Cards 搜索相关 lib 和测试。

## 约束

- 依赖变更必须通过 `package-lock.json` 固化。
- fuzzy 模式应尽量复刻 UA 的 Fuse 配置和 token OR 策略。
- 现有 semantic 模式测试必须继续通过。

## 风险

- 搜索排序变化可能影响用户习惯。
- Fuse 需要构建索引，模型大时要注意每次 render 的重复成本。
- 依赖安装会修改 lockfile，提交范围必须明确。

## 验收

- 新增或更新单测覆盖 typo/multi-token fuzzy 搜索。
- 现有搜索模式测试继续通过。
- `tsc`、lint、build 通过。
- 部署到 3000 后真实页面可搜索并打开下拉，console error 为 0。
