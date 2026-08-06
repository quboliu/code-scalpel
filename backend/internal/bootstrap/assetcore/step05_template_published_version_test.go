package assetcore

import "testing"

// 202607160307/202607160953 两批收编后 step05 的表清单已空，本 step 退化为
// no-op（保留以稳住 ledger 序列）。这里只钉住幂等重跑不报错。
func TestTemplatePublishedVersionStepIsNoOpAfterConsolidation(t *testing.T) {
	db := newTestDB(t)
	for run := 1; run <= 2; run++ {
		if err := migrateTemplatePublishedVersion(db, false); err != nil {
			t.Fatalf("migrateTemplatePublishedVersion run %d: %v", run, err)
		}
	}
}
