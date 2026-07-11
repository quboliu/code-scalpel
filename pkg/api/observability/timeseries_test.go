package observability

import (
	"context"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// 仿 pkg/api/graph 测试库先例：sqlite 不认 PG 默认值（gen_random_uuid），
// 用手写最小 DDL 建仅含查询所需列的表。jobs/generation_runs 需 join projects
// 做可见性过滤（数据隔离），故补 projects 表与关联列。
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
		`CREATE TABLE projects (id text primary key, owner_id text, visibility text)`,
		`CREATE TABLE agent_sessions (id text primary key, user_id text, created_at datetime, status text, total_prompt_tokens integer default 0, total_completion_tokens integer default 0)`,
		`CREATE TABLE jobs (id text primary key, project_id text, created_at datetime, status text)`,
		`CREATE TABLE routine_runs (id text primary key, user_id text, created_at datetime, status text)`,
		`CREATE TABLE generation_runs (id text primary key, project_id text, created_at datetime, status text)`,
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

	me := uuid.New()
	stranger := uuid.New()

	insert := func(id string, userID uuid.UUID, at time.Time, status string, tokens int) {
		if err := db.Exec(
			`INSERT INTO agent_sessions (id, user_id, created_at, status, total_prompt_tokens, total_completion_tokens) VALUES (?, ?, ?, ?, ?, ?)`,
			id, userID.String(), at, status, tokens, tokens,
		).Error; err != nil {
			t.Fatalf("seed %s: %v", id, err)
		}
	}
	insert("s1", me, now, "success", 100)
	insert("s2", me, now, "failed", 50)
	insert("s3", me, yesterday, "success", 30)
	insert("s4", me, longAgo, "success", 999)
	// 数据隔离钉子：他人会话（含高额 tokens）绝不能混进我的时序。
	insert("s5", stranger, now, "success", 100000)

	if err := db.Exec(`INSERT INTO projects (id, owner_id, visibility) VALUES ('p-mine', ?, 'private'), ('p-other', ?, 'private')`,
		me.String(), stranger.String()).Error; err != nil {
		t.Fatalf("seed projects: %v", err)
	}
	if err := db.Exec(`INSERT INTO jobs (id, project_id, created_at, status) VALUES ('j1', 'p-mine', ?, 'failed'), ('j2', 'p-other', ?, 'failed')`, now, now).Error; err != nil {
		t.Fatalf("seed job: %v", err)
	}

	service := &Service{repo: NewGormRepository(db)}
	resp, err := service.Timeseries(context.Background(), me, 1) // 会被钳到最小 7 天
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
		t.Fatalf("sessions.total = %v, want 2 today / 1 yesterday（他人会话必须排除）", series["sessions.total"])
	}
	if series["sessions.failed"][last] != 1 {
		t.Fatalf("sessions.failed = %v, want 1 today", series["sessions.failed"])
	}
	if series["tokens.total"][last] != 300 { // (100+100)+(50+50)；他人 100k tokens 必须排除
		t.Fatalf("tokens.total = %v, want 300 today", series["tokens.total"])
	}
	if series["jobs.failed"][last] != 1 || series["jobs.total"][last] != 1 {
		t.Fatalf("jobs series = %v / %v, want 1/1 today（他人 private 项目任务必须排除）", series["jobs.total"], series["jobs.failed"])
	}
	sum := 0.0
	for _, v := range series["sessions.total"] {
		sum += v
	}
	if sum != 3 {
		t.Fatalf("window sum = %v, want 3 (90 天前的行必须排除)", sum)
	}
}
