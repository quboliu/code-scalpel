package routine

import (
	"testing"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func mustParse(t *testing.T, kind models.RoutineScheduleKind, expr, tz string) *Schedule {
	t.Helper()
	s, err := ParseSchedule(kind, expr, tz)
	if err != nil {
		t.Fatalf("ParseSchedule(%s,%q,%q): %v", kind, expr, tz, err)
	}
	return s
}

func TestCronDailyNineAM(t *testing.T) {
	// 「每天早上九点」在 Asia/Singapore。
	s := mustParse(t, models.ScheduleKindCron, "0 9 * * *", "Asia/Singapore")
	loc, _ := time.LoadLocation("Asia/Singapore")
	from := time.Date(2026, 6, 10, 10, 0, 0, 0, loc) // 已过当天 9 点
	next := s.NextRun(from)
	want := time.Date(2026, 6, 11, 9, 0, 0, 0, loc)
	if !next.Equal(want) {
		t.Fatalf("next = %v, want %v", next, want)
	}
}

func TestCronStepAndList(t *testing.T) {
	s := mustParse(t, models.ScheduleKindCron, "*/15 0 * * *", "UTC")
	from := time.Date(2026, 1, 1, 0, 2, 0, 0, time.UTC)
	next := s.NextRun(from)
	want := time.Date(2026, 1, 1, 0, 15, 0, 0, time.UTC)
	if !next.Equal(want) {
		t.Fatalf("next = %v, want %v", next, want)
	}
}

func TestCronDomDowUnion(t *testing.T) {
	// 标准 Vixie cron：dom 与 dow 都限定时取并集。1 号或周一。
	s := mustParse(t, models.ScheduleKindCron, "0 0 1 * 1", "UTC")
	// 2026-06-10 是周三；下一个匹配应是 6-15（周一）而非 7-1。
	from := time.Date(2026, 6, 10, 12, 0, 0, 0, time.UTC)
	next := s.NextRun(from)
	want := time.Date(2026, 6, 15, 0, 0, 0, 0, time.UTC)
	if !next.Equal(want) {
		t.Fatalf("next = %v, want %v", next, want)
	}
}

func TestIntervalNextAndMinGap(t *testing.T) {
	s := mustParse(t, models.ScheduleKindInterval, "2h", "UTC")
	from := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	if got := s.NextRun(from); !got.Equal(from.Add(2 * time.Hour)) {
		t.Fatalf("interval next = %v", got)
	}
	if gap := s.minGap(from); gap != 2*time.Hour {
		t.Fatalf("minGap = %v, want 2h", gap)
	}
}

func TestOncePastReturnsZero(t *testing.T) {
	s := mustParse(t, models.ScheduleKindOnce, "2020-01-01T00:00:00Z", "UTC")
	if got := s.NextRun(time.Now()); !got.IsZero() {
		t.Fatalf("past once should return zero, got %v", got)
	}
}

func TestParseDuration(t *testing.T) {
	cases := map[string]time.Duration{
		"30m": 30 * time.Minute,
		"2h":  2 * time.Hour,
		"1d":  24 * time.Hour,
	}
	for in, want := range cases {
		got, err := ParseDuration(in)
		if err != nil || got != want {
			t.Fatalf("ParseDuration(%q) = %v,%v want %v", in, got, err, want)
		}
	}
	if _, err := ParseDuration("nonsense"); err == nil {
		t.Fatal("expected error for bad duration")
	}
}

func TestInvalidCronFieldCount(t *testing.T) {
	if _, err := ParseSchedule(models.ScheduleKindCron, "0 9 * *", "UTC"); err == nil {
		t.Fatal("expected error for 4-field cron")
	}
}

func TestCronMinGapHourly(t *testing.T) {
	// 每小时一次 → minGap 1h，满足 handler 但不满足 agentic(1h 边界)。
	s := mustParse(t, models.ScheduleKindCron, "0 * * * *", "UTC")
	from := time.Date(2026, 1, 1, 0, 30, 0, 0, time.UTC)
	if gap := s.minGap(from); gap != time.Hour {
		t.Fatalf("hourly minGap = %v, want 1h", gap)
	}
}
