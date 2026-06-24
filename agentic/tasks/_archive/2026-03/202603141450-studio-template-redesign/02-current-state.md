# 现状分析

## 工作台（Studio）
- 427 行主页面 + 654 行组件文件
- 混合了「创建生成任务」+「查看运行状态」+「查看产物」+「反馈/修订」
- 左侧：模板选择 + 生成表单 + 模板预览
- 右侧：摘要卡片 + 最近运行 + 最近产物 + 工作流时间线
- 问题：功能太杂，不像一个生成 Agent，更像一个任务管理面板

## 文档模板页面
- 205 行，两栏布局（列表 + 创建表单）
- 使用 TemplateList 共享组件
- 卡片设计简陋，无预览
- 创建表单字段过多且无引导

## 图形模板页面
- 205 行，与文档模板几乎完全一样
- 仅 kind 和默认 engine 不同

## 模板详情页
- 443 行，元数据编辑 + 版本创建 + 版本历史
- JSON 字段编辑体验差
- 无模板预览/渲染
- 版本历史为只读折叠面板

## API 端点
- templates: categories, list, get, create, update, versions, getVersion, createVersion
- generation: create, list, get, cancel, retry
- artifacts: list, get, getLineage, getContent, download, getReport, downloadReport, listFeedback, createFeedback, createRevision
