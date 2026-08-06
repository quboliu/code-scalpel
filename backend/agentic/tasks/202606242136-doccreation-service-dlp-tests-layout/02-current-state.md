# 现状分析

## 当前实现位置

`pkg/api/doccreation/service_test.go` 当前包含：

- 顶部 fake adapter 与 `seedDocCreationProposalFixture`
- 基础 helper 测试
- template / Plan / DLP / web search / discovery / comments / Proposal / publish / preset / collaborator / source document 等服务测试

其中 DLP 测试位于约 542-607 行，夹在 Plan recommendation 与 web search 测试之间。

## 关键路径

DLP 服务测试通过 `newDocCreationTestDB` 和 `seedDocCreationProposalFixture` 创建 Document 与 Revision fixture，然后调用：

- `svc.ScanDraftDLP`
- `svc.RedactDraftDLP`

并断言扫描不修改 Document、脱敏 apply 会创建 Revision。

## 已知问题

DLP 测试与 web search、Plan、Proposal 测试混排，阅读时需要在一个综合文件中定位业务簇。随着 implementation 已经拆出 `dlp.go` 和 `handler_dlp.go`，测试 locality 反而落后于代码布局。

## 影响上下游

本次只移动测试函数。共享 fixture 与 helper 仍在同 package 下，因此新测试文件可以直接复用，不需要导出新 interface。

## 架构判断

`service_dlp_test.go` 不引入新的 seam，只是把 DLP 这个测试 slice 放到与 `dlp.go` 更接近的文件。删除该文件不会删除复杂度，测试复杂度会回流到综合测试文件；因此它的价值在于 locality 和后续拆分的可持续性。
