// Package graphtest 是 Code Scalpel 的语义分析产物（IR / Neo4j 图谱）契约断言库。
//
// 结构不变量与 canonical 词表的**单一实现**已下沉到生产包 pkg/ircontract（IR 良构契约），
// 由写入门（pkg/graph/neo4j validateIR）与本测试契约共用同一检测，避免规则各抄一份后漂移
// （详见 task 202606091119-ir-contract-consolidation）。本文件保留测试侧的断言糖
// （testing.TB 包装），逻辑委托给 ircontract。
package graphtest

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/ircontract"
	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

// Violation 是一条结构不变量违规（别名指向单一来源 ircontract.Violation）。
type Violation = ircontract.Violation

// CheckIR 对一个 AnalysisResult 跑全部结构不变量（委托 ircontract.CheckIRInvariants）。
func CheckIR(ar *irv1.AnalysisResult) []Violation {
	return ircontract.CheckIRInvariants(ar)
}

// AssertValidIR 在测试中断言 IR 良构（无任何不变量违规），否则 t.Fatal 并打印全部违规。
func AssertValidIR(t testing.TB, ar *irv1.AnalysisResult) {
	t.Helper()
	vs := ircontract.CheckIRInvariants(ar)
	if len(vs) > 0 {
		t.Fatalf("IR has %d invariant violation(s):\n%s", len(vs), ircontract.FormatViolations(vs))
	}
}

// FormatViolations 把违规列表排序后格式化为多行字符串（委托 ircontract）。
func FormatViolations(vs []Violation) string {
	return ircontract.FormatViolations(vs)
}
