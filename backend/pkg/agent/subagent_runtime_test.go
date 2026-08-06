package agent

import (
	"testing"

	"github.com/google/uuid"
)

func TestSubAgentRunOptionsCarryActorAndLineage(t *testing.T) {
	userID := uuid.New()
	agentID := uuid.New()
	options := subAgentRunOptions(userID, agentID)
	ref := conversationRefFromOptions(uuid.New(), options)

	if ref.UserID == nil || *ref.UserID != userID {
		t.Fatalf("subagent user = %v, want %s", ref.UserID, userID)
	}
	if ref.Surface != "subagent" || !ref.IsSidechain || ref.AgentID != agentID.String() {
		t.Fatalf("subagent lineage = %+v", ref)
	}
	if ref.ConversationID != nil {
		t.Fatal("subagent must remain an independent in-memory trajectory until sidechain leaf persistence has its own CAS semantics")
	}
}

func TestEngineInheritLoopRuntimeCopiesDecisionDependencies(t *testing.T) {
	flags := NewFeatureFlags()
	hooks := NewHookManager()
	safety := NewSafetyClassifier()
	permissions := NewPermissionStore(RoleAdmin)
	providers := NewProviderRegistry()
	middleware := &LoggingMiddleware{}
	parent := &AgentLoop{
		featureFlags:               flags,
		hookMgr:                    hooks,
		safetyClassifier:           safety,
		permissionStore:            permissions,
		providerRegistry:           providers,
		blockProjectScopedFallback: true,
		dispatcher:                 &ToolDispatcher{middlewares: []ToolMiddleware{middleware}},
	}
	child := &AgentLoop{dispatcher: &ToolDispatcher{}}
	engine := &Engine{loop: parent}

	engine.inheritLoopRuntime(child)

	if child.featureFlags != flags || child.hookMgr != hooks || child.safetyClassifier != safety || child.permissionStore != permissions || child.providerRegistry != providers {
		t.Fatal("child loop did not inherit parent runtime decision dependencies")
	}
	if !child.blockProjectScopedFallback || len(child.dispatcher.middlewares) != 1 || child.dispatcher.middlewares[0] != middleware {
		t.Fatal("child loop did not inherit the parent tool authorization chain")
	}
}
