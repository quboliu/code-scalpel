# 202603111010-studio-information-architecture-refactor-20260311 现状分析

## 当前功能实现位置

- 主页面：`web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- 当前没有 Studio 子路由
- 所有工作台状态都堆在单一页面组件中

## 关键代码路径

- 页面同时发起项目、模板、run、artifact、content、feedback、report、lineage 多组查询
- 左侧负责输入编排、模板预览、最近运行
- 右侧负责 summary、artifact 列表、artifact tabs、workflow、report、feedback、lineage

## 数据流/调用链

1. 用户进入 `/studio`
2. 页面加载项目、模板、runs、artifacts
3. 选中 artifact 后再加载 content / feedback / report / lineage
4. 用户在同一页面内继续做 feedback、revision、download 等操作

## 已知问题

- 首屏承载的信息过多
- 执行过程和产物阅读混杂
- artifact tabs 虽然比线性页面好，但仍然嵌在一个大页面里
- 页面既像“首页”又像“详情页”，角色不明确

## 与本次需求相关的模块、接口、配置

- `api.generation.list/get/cancel/retry/create`
- `api.artifacts.list/get/getContent/getReport/listFeedback/createFeedback/createRevision/getLineage`
- `api.templates.list/get/getVersion`

## 可能受影响的上下游

- Studio 浏览器 smoke 脚本
- 用户从项目详情页进入工作台后的使用路径
- 下载、反馈、修订、lineage 等操作入口
