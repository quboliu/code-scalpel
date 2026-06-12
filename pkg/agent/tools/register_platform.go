package tools

import (
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/pkg/agent"
	memstore "github.com/quboliu/code-scalpel/backend/pkg/memory"
)

// PlatformDeps holds dependencies for platform-level tools.
type PlatformDeps struct {
	DB     *gorm.DB
	Memory *memstore.Store
	// Skills backs the progressive-disclosure tools (list_skills / use_skill).
	// When nil those two tools are skipped. Satisfied by *agent.SessionStore.
	Skills SkillProvider
}

// RegisterPlatformTools registers all platform-level tools for Cody.
func RegisterPlatformTools(r *agent.ToolRegistry, deps *PlatformDeps) {
	r.MustRegister(&ListProjectsTool{DB: deps.DB})
	r.MustRegister(&GetProjectSummaryTool{DB: deps.DB})
	r.MustRegister(&SwitchProjectContextTool{DB: deps.DB})
	r.MustRegister(&RequestPageActionTool{})
	if deps.Memory != nil {
		r.MustRegister(&RecallMemoryTool{Store: deps.Memory})
		r.MustRegister(&SaveMemoryTool{Store: deps.Memory})
	}
	// Progressive-disclosure skill tools (ADR 0016 §九 Q7): let the model
	// discover and pull skill playbooks into context mid-loop. Registered onto
	// the unified registry, so Cody (full registry) sees them
	// automatically; the `/` arm-the-turn / RunSkill pre-selection paths are
	// untouched and orthogonal.
	if deps.Skills != nil {
		r.MustRegister(&ListSkillsTool{Skills: deps.Skills})
		r.MustRegister(&UseSkillTool{Skills: deps.Skills})
	}
}
