// Package handlers 实现预制（system origin）确定性例程 handler——A 档纯规则内核：
// 只读 + 写 owner 自己地盘 + 站内通知，绝不执行用户任意代码（多租户安全，ADR 0017 决策三）。
package handlers

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/quboliu/code-scalpel/backend/internal/models"
	"github.com/quboliu/code-scalpel/backend/pkg/routine"
)

// AutomationDigest 是首批预制 handler 之一：汇总 owner 近 N 天的例程运行健康度。
// 纯 SQL、确定性、只读自己的数据——示范 handler 机制端到端，无需 LLM。
type AutomationDigest struct{}

// 编译期断言实现 routine.Handler。
var _ routine.Handler = (*AutomationDigest)(nil)

func (h *AutomationDigest) Key() string   { return "automation_digest" }
func (h *AutomationDigest) Title() string { return "自动化健康摘要" }
func (h *AutomationDigest) Description() string {
	return "汇总你最近一段时间内所有例程的运行情况（成功/失败/跳过计数 + 失败的例程清单），生成一份健康摘要。"
}

func (h *AutomationDigest) ParamsSchema() []routine.ParamSpec {
	return []routine.ParamSpec{
		{Name: "window_days", Type: "integer", Required: false, Description: "回看天数（默认 7）"},
	}
}

func (h *AutomationDigest) Run(ctx context.Context, deps routine.HandlerDeps, in routine.HandlerInput) (string, error) {
	if deps.DB == nil {
		return "", fmt.Errorf("automation_digest: db not wired")
	}
	windowDays := 7
	if v, ok := in.Params["window_days"]; ok {
		switch n := v.(type) {
		case float64:
			if n >= 1 {
				windowDays = int(n)
			}
		case int:
			if n >= 1 {
				windowDays = n
			}
		}
	}
	since := time.Now().AddDate(0, 0, -windowDays)

	type statusCount struct {
		Status string
		N      int64
	}
	var counts []statusCount
	if err := deps.DB.WithContext(ctx).Model(&models.RoutineRun{}).
		Select("status, count(*) as n").
		Where("user_id = ? AND created_at >= ?", in.OwnerID, since).
		Group("status").Scan(&counts).Error; err != nil {
		return "", fmt.Errorf("count runs: %w", err)
	}

	// 当前处于熔断暂停（连续失败）的例程清单。
	var paused []models.Routine
	if err := deps.DB.WithContext(ctx).
		Where("owner_id = ? AND state = ? AND consecutive_failures > 0", in.OwnerID, models.RoutineStatePaused).
		Order("consecutive_failures DESC").Limit(20).Find(&paused).Error; err != nil {
		return "", fmt.Errorf("list paused: %w", err)
	}

	var b strings.Builder
	fmt.Fprintf(&b, "# 自动化健康摘要（近 %d 天）\n\n", windowDays)
	if len(counts) == 0 {
		b.WriteString("近期没有任何例程运行记录。\n")
	} else {
		b.WriteString("## 运行计数\n\n")
		for _, c := range counts {
			fmt.Fprintf(&b, "- %s：%d 次\n", c.Status, c.N)
		}
	}
	if len(paused) > 0 {
		b.WriteString("\n## ⚠️ 已熔断暂停的例程\n\n")
		for i := range paused {
			fmt.Fprintf(&b, "- 《%s》（连续失败 %d 次）\n", paused[i].Name, paused[i].ConsecutiveFailures)
		}
		b.WriteString("\n建议检查这些例程的配置或暂时无需的可删除。\n")
	}
	return b.String(), nil
}
