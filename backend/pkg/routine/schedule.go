// Package routine 实现定时例程（Routine）的调度、执行与领域服务。
//
// schedule.go 是自包含的调度表达式解析器——支持三类（见 models.RoutineScheduleKind）：
//   - cron：标准 5 段（分 时 日 月 周），支持 * , - / 语法
//   - interval：如 "30m" / "2h" / "1d"
//   - once：RFC3339 时刻，跑一次
//
// 不引第三方 cron 库（沙箱网络不稳 + 自包含可测，契合「不引重运维组件」基调）。
// 所有时间计算在例程自带的 IANA 时区下进行——「每天早上九点」是 owner 时区的九点。
package routine

import (
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
)

// Schedule 是解析后的调度规格。
type Schedule struct {
	Kind     models.RoutineScheduleKind
	Expr     string
	Location *time.Location

	// cron
	cron *cronSpec
	// interval
	interval time.Duration
	// once
	at time.Time
}

// ParseSchedule 解析一条例程的调度规格。tz 为 IANA 时区名（空 = UTC）。
func ParseSchedule(kind models.RoutineScheduleKind, expr, tz string) (*Schedule, error) {
	loc := time.UTC
	if tz != "" {
		l, err := time.LoadLocation(tz)
		if err != nil {
			return nil, fmt.Errorf("invalid timezone %q: %w", tz, err)
		}
		loc = l
	}
	s := &Schedule{Kind: kind, Expr: strings.TrimSpace(expr), Location: loc}
	switch kind {
	case models.ScheduleKindCron:
		c, err := parseCron(s.Expr)
		if err != nil {
			return nil, err
		}
		s.cron = c
	case models.ScheduleKindInterval:
		d, err := ParseDuration(s.Expr)
		if err != nil {
			return nil, err
		}
		if d < time.Minute {
			return nil, fmt.Errorf("interval too short: %s (min 1m)", s.Expr)
		}
		s.interval = d
	case models.ScheduleKindOnce:
		t, err := time.Parse(time.RFC3339, s.Expr)
		if err != nil {
			return nil, fmt.Errorf("invalid once timestamp %q (want RFC3339): %w", s.Expr, err)
		}
		s.at = t
	default:
		return nil, fmt.Errorf("unknown schedule kind: %s", kind)
	}
	return s, nil
}

// NextRun 返回严格晚于 after 的下一次触发时刻。
// 循环类（cron/interval）永远返回未来点（不补跑过期）。
// once 返回固定时刻；若已 ≤ after，返回零值（由调用方判定是否在 grace 窗内补跑或标 missed）。
func (s *Schedule) NextRun(after time.Time) time.Time {
	switch s.Kind {
	case models.ScheduleKindInterval:
		return after.Add(s.interval)
	case models.ScheduleKindOnce:
		if !s.at.After(after) {
			return time.Time{}
		}
		return s.at
	case models.ScheduleKindCron:
		return s.cron.next(after.In(s.Location))
	default:
		return time.Time{}
	}
}

// IsRecurring 报告是否为循环类（cron/interval），用于「不补跑」策略判定。
func (s *Schedule) IsRecurring() bool {
	return s.Kind == models.ScheduleKindCron || s.Kind == models.ScheduleKindInterval
}

var durationRe = regexp.MustCompile(`^(\d+)\s*(m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days)$`)

// ParseDuration 解析 "30m" / "2h" / "1d" 形式的间隔（仿 hermes parse_duration）。
func ParseDuration(s string) (time.Duration, error) {
	s = strings.ToLower(strings.TrimSpace(s))
	m := durationRe.FindStringSubmatch(s)
	if m == nil {
		return 0, fmt.Errorf("invalid duration %q (use like 30m, 2h, 1d)", s)
	}
	n, _ := strconv.Atoi(m[1])
	switch m[2][0] {
	case 'm':
		return time.Duration(n) * time.Minute, nil
	case 'h':
		return time.Duration(n) * time.Hour, nil
	case 'd':
		return time.Duration(n) * 24 * time.Hour, nil
	}
	return 0, fmt.Errorf("invalid duration unit in %q", s)
}

// --- 5 段 cron 解析 ---

type cronSpec struct {
	minute [60]bool
	hour   [24]bool
	dom    [32]bool // 1-31
	month  [13]bool // 1-12
	dow    [7]bool  // 0-6, 0=Sunday
	domSet bool     // dom 是否被显式限定（非 *）
	dowSet bool     // dow 是否被显式限定（非 *）
}

func parseCron(expr string) (*cronSpec, error) {
	fields := strings.Fields(expr)
	if len(fields) != 5 {
		return nil, fmt.Errorf("cron must have 5 fields (min hour dom month dow), got %d: %q", len(fields), expr)
	}
	c := &cronSpec{}
	if err := parseField(fields[0], 0, 59, c.minute[:]); err != nil {
		return nil, fmt.Errorf("cron minute: %w", err)
	}
	if err := parseField(fields[1], 0, 23, c.hour[:]); err != nil {
		return nil, fmt.Errorf("cron hour: %w", err)
	}
	if err := parseField(fields[2], 1, 31, c.dom[:]); err != nil {
		return nil, fmt.Errorf("cron day-of-month: %w", err)
	}
	c.domSet = fields[2] != "*"
	if err := parseField(fields[3], 1, 12, c.month[:]); err != nil {
		return nil, fmt.Errorf("cron month: %w", err)
	}
	if err := parseField(fields[4], 0, 6, c.dow[:]); err != nil {
		return nil, fmt.Errorf("cron day-of-week: %w", err)
	}
	c.dowSet = fields[4] != "*"
	return c, nil
}

// parseField 把一个 cron 字段（*, a, a-b, a,b, */n, a-b/n）填进 set[min..max]。
func parseField(field string, min, max int, set []bool) error {
	for _, part := range strings.Split(field, ",") {
		step := 1
		rangeSpec := part
		if slash := strings.Index(part, "/"); slash >= 0 {
			rangeSpec = part[:slash]
			s, err := strconv.Atoi(part[slash+1:])
			if err != nil || s < 1 {
				return fmt.Errorf("invalid step in %q", part)
			}
			step = s
		}
		lo, hi := min, max
		if rangeSpec != "*" {
			if dash := strings.Index(rangeSpec, "-"); dash >= 0 {
				a, err1 := strconv.Atoi(rangeSpec[:dash])
				b, err2 := strconv.Atoi(rangeSpec[dash+1:])
				if err1 != nil || err2 != nil {
					return fmt.Errorf("invalid range %q", rangeSpec)
				}
				lo, hi = a, b
			} else {
				v, err := strconv.Atoi(rangeSpec)
				if err != nil {
					return fmt.Errorf("invalid value %q", rangeSpec)
				}
				lo, hi = v, v
			}
		}
		if lo < min || hi > max || lo > hi {
			return fmt.Errorf("value out of range [%d,%d] in %q", min, max, part)
		}
		for i := lo; i <= hi; i += step {
			set[i] = true
		}
	}
	return nil
}

// next 计算严格晚于 after 的下一个匹配时刻（after 已在目标时区）。
// 逐分钟向前推进，最多搜 4 年（cron 可表达的最长稀疏周期上界）。
func (c *cronSpec) next(after time.Time) time.Time {
	t := after.Truncate(time.Minute).Add(time.Minute)
	limit := t.AddDate(4, 0, 0)
	for t.Before(limit) {
		if !c.month[int(t.Month())] {
			// 跳到下月 1 号 0 点
			t = time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, t.Location()).AddDate(0, 1, 0)
			continue
		}
		if c.dayMatch(t) && c.hour[t.Hour()] && c.minute[t.Minute()] {
			return t
		}
		t = t.Add(time.Minute)
	}
	return time.Time{}
}

// dayMatch 实现 cron 的「日」语义：dom 与 dow 都被限定时取并集（标准 Vixie cron 行为）。
func (c *cronSpec) dayMatch(t time.Time) bool {
	domOK := c.dom[t.Day()]
	dowOK := c.dow[int(t.Weekday())]
	switch {
	case c.domSet && c.dowSet:
		return domOK || dowOK
	case c.domSet:
		return domOK
	case c.dowSet:
		return dowOK
	default:
		return true
	}
}
