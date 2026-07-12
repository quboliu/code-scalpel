package middleware

import "github.com/gin-gonic/gin"

// LLMCostRoutes 声明**所有会真正调用 LLM 的路由**（按 gin 的 FullPath 模式书写）。
//
// task 202607120521 / 评审 R6（成本炸弹）：全站原本只有 4 个限流器
// （auth_public / observability_overview / cody_public / graph_query），而 drawchat SSE、
// doccreation 生成、studio edit、generation run、agent analyze/ask/run、已登录 Cody
// **全部裸挂 authMiddleware**——单个账号可以无限打 LLM，token 成本没有任何上限。
// 商业化之前这必炸。
//
// 为什么集中成一张表，而不是在 6 个 handler 里各挂各的限流器：
// 后者是 6 个补丁，第 7 个 LLM 端点上线时照样会忘。这张表是一个 choke point——
// 加新 LLM 端点时必须来这里登记，而 TestLLMCostRoutesExist 会盯着它不许写幽灵条目。
//
// 诚实边界：这张表挡住的是「调用频率」，**不是 token 配额**。同一账号仍可在限流额度内
// 持续消耗 token。真正的 per-user 每日 token 配额需要 token 记账体系（agent_sessions
// 已有 token 字段，但 generation/artifact run 没有），属第二波 Run Control Plane 的工作，
// 见交付文档「未完成项」。
var LLMCostRoutes = map[string]bool{
	// Draw Agent：SSE 长连接 + 多轮工具调用，单次成本最高。
	"/api/v1/draw-agent/chat": true,

	// Cody（已登录）。匿名 Cody 走 /cody/public/chat，已由 cody_public 按 IP 限流。
	"/api/v1/cody/chat": true,

	// Studio AI 编辑。
	"/api/v1/studio/edit": true,

	// 文档创作：按 plan 生成正文。
	"/api/v1/doc-creation/plans/:id/generate": true,

	// 生成 run：创建即入队跑 LLM。
	"/api/v1/projects/:id/generation/runs": true,

	// Agent 三个入口：分析 / 提问 / 跑 skill，都会进 agent loop。
	"/api/v1/projects/:id/agent/analyze": true,
	"/api/v1/projects/:id/agent/ask":     true,
	"/api/v1/projects/:id/agent/run":     true,
}

// LLMRateLimit 只对 LLMCostRoutes 里登记的路由施加限流，其余请求原样放行。
//
// 挂在 /api/v1 组上即可覆盖全部 LLM 端点——不必逐个改 handler 的 RegisterRoutes 签名，
// 也就不存在「新 handler 忘了传限流器」这条失败路径。
func LLMRateLimit(limiter gin.HandlerFunc) gin.HandlerFunc {
	return func(c *gin.Context) {
		// FullPath 返回的是**匹配到的路由模式**（如 /api/v1/projects/:id/agent/ask），
		// 不是带真实 id 的具体 URL，所以可以直接与声明表比对。
		if !LLMCostRoutes[c.FullPath()] {
			c.Next()
			return
		}
		// 命中：交给限流器。限流器放行时自己会 c.Next()，超限时 AbortWithStatusJSON(429)。
		limiter(c)
	}
}
