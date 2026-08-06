# 03 方案设计 —— 方法 qn 带包限定

## 现状（源码坐实）

- `ir_converter.go` 三处方法 qn = `fmt.Sprintf("(%s).%s", recv, name)`（104/283/384），无包。
- 函数 qn = `pkg.PkgPath + ".%s"`（带包，干净）；方法节点 ID 也带包（`method:pkg.Recv.Name`）——唯独 qn 字段漏包。
- 下游 `entityPackageExpr` 有 `WHEN q CONTAINS '.(' THEN split(q,'.(')[0]` 分支，**专为 `pkg.(Recv).Method` 设计**——只要 qn 带包即正确切包。
- 伪包入图两路：imports（337）+ 外部 callee（388），二者亦支撑 library 分析 → 不在本任务删（见 01 非目标）。

## 设计

新增 `methodQualifiedName(pkgPath, recv, name)`：
- pkgPath 非空 → `pkg/path.(Recv).Method`
- pkgPath 空 → 退回 `(Recv).Method`（包不可解析，下游归 unknown/剔除，安全）

三处站点改调用该 helper。**只改 qn 字段，不动节点 ID / 边 / 其它**，行为最小变更。

## 为何这一处修好两个面

`entityPackageExpr` 被 profile（经 GetProjectInsights CrossPackageCalls）和 insights UI（GetProjectInsights / drilldown）共享。qn 修正后，方法的包被正确切出 → 两处的 `(Receiver)` 伪包同时消失，且方法调用仍计入正确包（零覆盖损失，优于 `202606220308` 的剔除式治标）。`202606220308` 的 profile 层 `(`-剔除退化为冗余防御（无害保留）。

## 兼容性 / 回滚

- 测试安全：`crosspkg_groundtruth_test` 按节点 ID/文件目录推包（本就绕开缺包的 qn），不受影响；无测试硬断言 `(T).M` 格式。
- 需 reseed：图谱里存量方法 qn 仍是旧格式，须 re-analyze Go 项目（dogfood/prometheus）才生效。
- 回滚 = helper 退回 `(%s).%s` 即可。
- 无 schema / proto / 前端变更。

## 验证

- 单测 + 全 golang 包测试 + 全仓 build。
- live：rebuild worker → recreate worker/generation-worker → re-analyze dogfood → 查方法 qn 带包、entityPackageExpr 切包正确、profile 架构图 + insights 跨包无伪包。
