# 现状分析

## 当前实现位置

`service.go` 当前包含两类内容：

1. Service seam 与 wiring：
   - 错误定义
   - `SpacePublisher`
   - `DocumentCompletionProvider`
   - `Service` struct
   - `NewService`
   - `With*` 方法

2. Shared helper：
   - UUID / JSON / tags / word count / operation intent normalization
   - string slice JSON marshal / unmarshal
   - Plan / Proposal patch JSON id 提取
   - diagram reference id 和 usage 转换
   - map/value marshal
   - UUID pointer 比较

## 调用面

Shared helper 被广泛调用：

- `plans.go`：Plan 创建/更新/生成
- `documents.go`：Document 创建、更新、Revision、Export to Space
- `agent_runner.go`：agent input 归一化
- `proposal_apply.go`：Revision provenance
- `distill.go`、`templates.go`、`paradigm.go`：模板和蒸馏链路
- `proposal_diagrams.go`：Proposal 图表资产保存
- 多个测试文件

## 已知问题

- `service.go` 已经不再是主要业务实现文件，但仍放着大量 helper，导致文件名与职责不匹配。
- Shared helper 没有独立 Module 名称，后续维护者难以判断“这段逻辑是不是 Service 的一部分”。

## 上下游影响

本轮只移动同 package 函数。调用方不需要修改，外部 HTTP contract 和数据库逻辑不变。
