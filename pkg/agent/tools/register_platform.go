package tools

import (
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// PlatformDeps holds dependencies for platform-level tools.
type PlatformDeps struct {
	DB        *gorm.DB
	GlobalMem *agent.GlobalMemoryStore
}

// RegisterPlatformTools registers all platform-level tools for the advisor.
func RegisterPlatformTools(r *agent.ToolRegistry, deps *PlatformDeps) {
	r.MustRegister(&ListProjectsTool{DB: deps.DB})
	r.MustRegister(&GetProjectSummaryTool{DB: deps.DB})
	r.MustRegister(&SwitchProjectContextTool{DB: deps.DB})
	r.MustRegister(&RequestPageActionTool{})
	if deps.GlobalMem != nil {
		r.MustRegister(&RecallGlobalMemoryTool{Store: deps.GlobalMem})
		r.MustRegister(&SaveGlobalMemoryTool{Store: deps.GlobalMem})
	}
}
