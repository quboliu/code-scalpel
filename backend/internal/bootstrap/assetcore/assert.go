package assetcore

import (
	"fmt"
	"sort"

	"gorm.io/gorm"
)

// CountRows 返回某表（含软删过滤交由调用方控制，这里走裸 COUNT）的当前行数。
func CountRows(tx *gorm.DB, table string) (int64, error) {
	var n int64
	if err := tx.Table(table).Count(&n).Error; err != nil {
		return 0, fmt.Errorf("assetcore: count rows of %q: %w", table, err)
	}
	return n, nil
}

// AssertRowCountUnchanged 断言某表当前行数与迁移前 before 相等。用于「迁移不得增删行」
// 的对等保证（如 owner 回填只改值不改行数）。失败返回带前后值的 error。
func AssertRowCountUnchanged(tx *gorm.DB, table string, before int64) error {
	after, err := CountRows(tx, table)
	if err != nil {
		return err
	}
	if after != before {
		return fmt.Errorf("assetcore: row count of %q changed: before=%d after=%d", table, before, after)
	}
	return nil
}

// AssertIDSetEqual 断言「迁移后某查询得到的 id 集合」与迁移前快照 beforeIDs 逐元素相等
// （无序集合相等）。afterQuery 应是一个已构造好、select 出单列 id 的 *gorm.DB；本助手
// 负责 Pluck("id") 并比对。name 仅用于错误信息定位。
func AssertIDSetEqual(tx *gorm.DB, name string, beforeIDs []string, afterQuery *gorm.DB) error {
	var afterIDs []string
	if err := afterQuery.Pluck("id", &afterIDs).Error; err != nil {
		return fmt.Errorf("assetcore: assert %q pluck after ids: %w", name, err)
	}
	return assertStringSetEqual(name, beforeIDs, afterIDs)
}

func assertStringSetEqual(name string, before, after []string) error {
	beforeSet := make(map[string]struct{}, len(before))
	for _, id := range before {
		beforeSet[id] = struct{}{}
	}
	afterSet := make(map[string]struct{}, len(after))
	for _, id := range after {
		afterSet[id] = struct{}{}
	}

	var missing, extra []string
	for id := range beforeSet {
		if _, ok := afterSet[id]; !ok {
			missing = append(missing, id)
		}
	}
	for id := range afterSet {
		if _, ok := beforeSet[id]; !ok {
			extra = append(extra, id)
		}
	}
	if len(missing) == 0 && len(extra) == 0 {
		return nil
	}
	sort.Strings(missing)
	sort.Strings(extra)
	return fmt.Errorf("assetcore: id set %q differs: before=%d after=%d missing=%v extra=%v",
		name, len(before), len(after), missing, extra)
}
