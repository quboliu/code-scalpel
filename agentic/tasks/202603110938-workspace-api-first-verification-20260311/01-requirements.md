# 202603110938-workspace-api-first-verification-20260311 需求分析

## 需求背景

用户确认当前阶段不再优先推进平台 CLI，而是改用 API-first 方式验证知识生成工作台的主任务链路，目标是确认工作台核心能力在当前本地环境中真实可用。

根据最新 handoff 与已完成阶段，当前工作台主线应覆盖模板、generation run、artifact、report、feedback、revision、lineage 和 workflow 可见性等能力。

## 目标与非目标

### 目标

- 使用 API-first 方式验证知识生成工作台主链路
- 至少覆盖：
  - 登录
  - 模板/模板版本确认
  - generation run 创建
  - run 终态轮询
  - artifact 查询与内容读取
  - generation report 查询
  - artifact feedback 提交与列表
  - revision run 创建
  - lineage 查询
- 记录关键 ID、成功项、阻塞项与遗留问题

### 非目标

- 不以浏览器 UI 手工点击作为主验证手段
- 不优先验证 CLI 覆盖面
- 不引入无关业务改动

## 输入输出

### 输入

- 当前本地运行中的服务栈
- 管理员账号：
  - `admin@codescalpel.local`
  - `Admin123456!`
- 当前可用测试项目：
  - `96eab938-68c1-464a-a415-389cb6777742`

### 输出

- 一次完整的工作台主链路 API 验证记录
- generation run、artifact、feedback、revision、lineage 的关键验证证据
- 本次变更文档

## 影响范围

- generation API
- artifact API
- template API
- 本次变更文档目录

## 约束条件

- 优先复用当前本地服务与现有测试项目
- 验证必须基于真实 API 响应，不得只用文档推断
- 所有落盘文档必须为中文

## 风险点

- generation run 依赖 DeepSeek 配置与 worker 执行链路
- 运行时间可能受 provider 延迟影响
- 若模板、artifact 或 revision 数据不存在，需要先补创建步骤

## 验收标准

1. 登录成功并获取有效 token。
2. 至少一个模板和模板版本可被确认并用于创建 generation run。
3. generation run 成功创建并到达可解释终态。
4. artifact 列表与 artifact content/report 可成功读取。
5. feedback 可提交并可查询。
6. revision run 可创建，并能产生或关联新的 artifact 链路信息。
7. lineage API 返回可读链路数据。
