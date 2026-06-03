package agent

import (
	"context"

	"github.com/google/uuid"
)

// actorUserIDKey is the unexported context key under which the authenticated
// acting user's id is carried through a run. Using a struct{} key avoids
// collisions with any other package's context values.
type actorUserIDKey struct{}

// WithActorUserID returns a child context carrying the authenticated acting
// user's id. The loop seeds this at the top of RunFreeForm from the trusted
// options["user_id"] (set server-side from the auth middleware), never from
// LLM-supplied tool args — so owner-scoped write tools (e.g. save_diagram)
// cannot be tricked into writing under a spoofed owner.
//
// A uuid.Nil userID is treated as "no actor" and is not stored, so
// ActorUserIDFromContext stays fail-closed.
func WithActorUserID(ctx context.Context, userID uuid.UUID) context.Context {
	if userID == uuid.Nil {
		return ctx
	}
	return context.WithValue(ctx, actorUserIDKey{}, userID)
}

// ActorUserIDFromContext returns the authenticated acting user's id seeded by
// WithActorUserID, and ok=false when no (non-nil) actor is present. Owner-scoped
// tools must treat ok=false as a hard error rather than writing under a zero
// owner.
func ActorUserIDFromContext(ctx context.Context) (uuid.UUID, bool) {
	if ctx == nil {
		return uuid.Nil, false
	}
	v, ok := ctx.Value(actorUserIDKey{}).(uuid.UUID)
	if !ok || v == uuid.Nil {
		return uuid.Nil, false
	}
	return v, true
}
