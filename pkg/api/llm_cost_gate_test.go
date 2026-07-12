package api

// LLM 成本闸门的自检 —— task 202607120521 / 评审 R6。
//
// middleware.LLMCostRoutes 是「哪些路由会烧 LLM」的**声明表**，限流靠它命中。一张
// 声明表最危险的失效方式是**静默漂移**：路由改了名 / 挪了前缀，表里的旧模式再也匹配
// 不上任何东西，限流于是悄无声息地失效——而所有测试依然通过。
//
// 这个测试盯死那种情况：表里的每一条都必须真实存在于 gin engine 中。

import (
	"testing"

	"github.com/quboliu/code-scalpel/backend/pkg/api/middleware"
)

func TestLLMCostRoutesExist(t *testing.T) {
	engine := buildGateEngine(t)

	registered := map[string]bool{}
	for _, rt := range engine.Routes() {
		registered[rt.Path] = true
	}

	for pattern := range middleware.LLMCostRoutes {
		if !registered[pattern] {
			t.Errorf(
				"\nmiddleware.LLMCostRoutes 声明了 %q，但引擎里**没有**这条路由。\n"+
					"这意味着该模式匹配不到任何请求，LLM 限流对它形同虚设（成本闸门静默失效）。\n"+
					"要么路由被改名/挪走了（请同步更新声明表），要么这条本就是笔误。\n",
				pattern)
		}
	}

	if len(middleware.LLMCostRoutes) == 0 {
		t.Fatal("LLMCostRoutes 为空——LLM 端点将完全不限流，成本无上限（R6 回归）")
	}
}

// TestLLMCostRoutesCoverKnownGenerators 钉住已知的 LLM 入口，防止有人「顺手」把某条
// 删掉从而绕过限流。新增 LLM 端点时，应同时往这里加一行。
func TestLLMCostRoutesCoverKnownGenerators(t *testing.T) {
	mustCover := []string{
		"/api/v1/draw-agent/chat",
		"/api/v1/cody/chat",
		"/api/v1/studio/edit",
		"/api/v1/projects/:id/generation/runs",
		"/api/v1/projects/:id/agent/analyze",
		"/api/v1/projects/:id/agent/ask",
		"/api/v1/projects/:id/agent/run",
	}
	for _, p := range mustCover {
		if !middleware.LLMCostRoutes[p] {
			t.Errorf("%q 是已知的 LLM 入口，必须在 LLMCostRoutes 中登记，否则单账号可无限打 LLM（R6）", p)
		}
	}
}
