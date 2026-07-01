package drawtools

import (
	"context"
	"fmt"

	"github.com/quboliu/code-scalpel/backend/pkg/runtimeconfig"
)

func drawioLayoutMode(ctx context.Context, store *runtimeconfig.Store) (string, error) {
	if store == nil {
		return runtimeconfig.DrawioLayoutModeDirect, nil
	}
	snap, err := store.Effective(ctx)
	if err != nil {
		return "", fmt.Errorf("resolve drawio layout mode: %w", err)
	}
	mode, err := runtimeconfig.NormalizeDrawioLayoutMode(snap.Diagram.DrawioLayoutMode)
	if err != nil {
		return "", err
	}
	return mode, nil
}
