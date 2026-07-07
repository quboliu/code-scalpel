package observability

import (
	"context"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// 仿 pkg/api/graph 测试库先例：sqlite 不认 PG 默认值（gen_random_uuid），
// 用手写最小 DDL 建仅含查询所需列的表。
func newTimeseriesTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if sqlDB, err := db.DB(); err == nil {
		sqlDB.SetMaxOpenConns(1)
	}
	for _, ddl := range []string{
		`CREATE TABLE agent_sessions (id text primary key, created_at datetime, status text, total_prompt_tokens integer default 0, total_completion_tokens integer default 0)`,
		`CREATE TABLE jobs (id text primary key, created_at datetime, status text)`,
		`CREATE TABLE routine_runs (id text primary key, created_at datetime, status text)`,
		`CREATE TABLE generation_runs (id text primary key, created_at datetime, status text)`,
	} {
		if err := db.Exec(ddl).Error; err != nil {
			t.Fatalf("ddl: %v", err)
		}
	}
	return db
}

func TestTimeseriesBucketsByDayAndClampsRange(t *testing.T) {
	db := newTimeseriesTestDB(t)
	now := time.Now().UTC()
	yesterday := now.AddDate(0, 0, -1)
	longAgo := now.AddDate(0, 0, -90) // 窗口外，必须被排除

	insert := func(id string, at time.Time, status string, tokens int) {
		if err := db.Exec(
			`INSERT INTO agent_sessions (id, created_at, status, total_prompt_tokens, total_completion_tokens) VALUES (?, ?, ?, ?, ?)`,
			id, at, status, tokens, tokens,
		).Error; err != nil {
			t.Fatalf("seed %s: %v", id, err)
		}
	}
	insert("s1", now, "success", 100)
	insert("s2", now, "failed", 50)
	insert("s3", yesterday, "success", 30)
	insert("s4", longAgo, "success", 999)
	if err := db.Exec(`INSERT INTO jobs (id, created_at, status) VALUES ('j1', ?, 'failed')`, now).Error; err != nil {
		t.Fatalf("seed job: %v", err)
	}

	service := &Service{repo: NewGormRepository(db)}
	resp, err := service.Timeseries(context.Background(), 1) // 会被钳到最小 7 天
	if err != nil {
		t.Fatalf("timeseries: %v", err)
	}
	if len(resp.Days) != timeseriesMinDays {
		t.Fatalf("days = %d, want clamped to %d", len(resp.Days), timeseriesMinDays)
	}
	series := make(map[string][]float64)
	for _, s := range resp.Series {
		series[s.Key] = s.Points
	}
	last := len(resp.Days) - 1
	if series["sessions.total"][last] != 2 || series["sessions.total"][last-1] != 1 {
		t.Fatalf("sessions.total = %v, want 2 today / 1 yesterday", series["sessions.total"])
	}
	if series["sessions.failed"][last] != 1 {
		t.Fatalf("sessions.failed = %v, want 1 today", series["sessions.failed"])
	}
	if series["tokens.total"][last] != 300 { // (100+100)+(50+50)
		t.Fatalf("tokens.total = %v, want 300 today", series["tokens.total"])
	}
	if series["jobs.failed"][last] != 1 || series["jobs.total"][last] != 1 {
		t.Fatalf("jobs series = %v / %v, want 1/1 today", series["jobs.total"], series["jobs.failed"])
	}
	sum := 0.0
	for _, v := range series["sessions.total"] {
		sum += v
	}
	if sum != 3 {
		t.Fatalf("window sum = %v, want 3 (90 天前的行必须排除)", sum)
	}
}
