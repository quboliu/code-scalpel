package tools

import (
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
)

// PlatformDeps holds dependencies for platform-level tools.
type PlatformDeps struct {
	DB        *gorm.DB
	GlobalMem *agent.GlobalMemoryStore
	// Skills backs the progressive-disclosure tools (list_skills / use_skill).
	// When nil those two tools are skipped. Satisfied by *agent.SessionStore.
	Skills SkillProvider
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
	// Progressive-disclosure skill tools (ADR 0016 §九 Q7): let the model
	// discover and pull skill playbooks into context mid-loop. Registered onto
	// the unified registry, so Cody/advisor (full registry) sees them
	// automatically; the `/` arm-the-turn / RunSkill pre-selection paths are
	// untouched and orthogonal.
	if deps.Skills != nil {
		r.MustRegister(&ListSkillsTool{Skills: deps.Skills})
		r.MustRegister(&UseSkillTool{Skills: deps.Skills})
	}
}
