package runtimeconfig

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
)

func TestSnapshotResolveVision(t *testing.T) {
	tests := []struct {
		name       string
		snap       Snapshot
		available  bool
		wantSource string
		wantModel  string
	}{
		{
			name: "main generation multimodal wins",
			snap: Snapshot{
				Generation: GenerationSettings{
					Provider: "openai",
					Model:    "gpt-4o-mini",
					BaseURL:  "https://api.openai.com",
					APIKey:   "gen-key",
				},
				Vision: VisionSettings{
					Provider: "siliconflow",
					Model:    "Qwen/Qwen3-VL-8B-Instruct",
					BaseURL:  "https://api.siliconflow.cn/v1",
					APIKey:   "vision-key",
					Enabled:  true,
				},
			},
			available:  true,
			wantSource: "generation",
			wantModel:  "gpt-4o-mini",
		},
		{
			name: "text main uses vision aux",
			snap: Snapshot{
				Generation: GenerationSettings{Provider: "deepseek", Model: "deepseek-chat"},
				Vision: VisionSettings{
					Provider: "siliconflow",
					Model:    "Qwen/Qwen3-VL-8B-Instruct",
					BaseURL:  "https://api.siliconflow.cn/v1",
					APIKey:   "vision-key",
					Enabled:  true,
				},
			},
			available:  true,
			wantSource: "vision_aux",
			wantModel:  "Qwen/Qwen3-VL-8B-Instruct",
		},
		{
			name:       "neither available",
			snap:       Snapshot{Generation: GenerationSettings{Provider: "deepseek", Model: "deepseek-chat"}},
			available:  false,
			wantSource: "",
			wantModel:  "",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, model, _, _, available, source := tt.snap.ResolveVision()
			if available != tt.available {
				t.Fatalf("available = %v, want %v", available, tt.available)
			}
			if source != tt.wantSource {
				t.Fatalf("source = %q, want %q", source, tt.wantSource)
			}
			if model != tt.wantModel {
				t.Fatalf("model = %q, want %q", model, tt.wantModel)
			}
		})
	}
}

func TestVisionPatchRoundTripAndPublicMasking(t *testing.T) {
	store := newRuntimeConfigTestStore(t)
	ctx := context.Background()

	provider := " siliconflow "
	model := " Qwen/Qwen3-VL-8B-Instruct "
	baseURL := " https://api.siliconflow.cn/v1/ "
	apiKey := "sk-vision-secret"
	enabled := true
	snap, err := store.UpdateVision(ctx, VisionPatch{
		Provider: &provider,
		Model:    &model,
		BaseURL:  &baseURL,
		APIKey:   &apiKey,
		Enabled:  &enabled,
	}, nil)
	if err != nil {
		t.Fatalf("UpdateVision: %v", err)
	}

	if snap.Vision.Provider != "siliconflow" ||
		snap.Vision.Model != "Qwen/Qwen3-VL-8B-Instruct" ||
		snap.Vision.BaseURL != "https://api.siliconflow.cn/v1" ||
		snap.Vision.APIKey != "sk-vision-secret" ||
		!snap.Vision.Enabled {
		t.Fatalf("unexpected vision snapshot: %+v", snap.Vision)
	}

	nextModel := "Qwen/Qwen3-VL-32B-Instruct"
	snap, err = store.UpdateVision(ctx, VisionPatch{Model: &nextModel}, nil)
	if err != nil {
		t.Fatalf("merge UpdateVision: %v", err)
	}
	if snap.Vision.Model != nextModel || snap.Vision.APIKey != apiKey {
		t.Fatalf("patch should merge without dropping key, got %+v", snap.Vision)
	}

	pub := snap.Public()
	if !pub.Vision.Configured || pub.Vision.APIKeyMasked == "" || strings.Contains(pub.Vision.APIKeyMasked, apiKey) {
		t.Fatalf("public vision masking failed: %+v", pub.Vision)
	}
	if !pub.VisionAvailable || pub.VisionSource != "vision_aux" {
		t.Fatalf("public vision availability = %v/%q, want true/vision_aux", pub.VisionAvailable, pub.VisionSource)
	}
	raw, err := json.Marshal(pub)
	if err != nil {
		t.Fatalf("marshal public: %v", err)
	}
	if strings.Contains(string(raw), apiKey) {
		t.Fatalf("public snapshot leaked raw API key: %s", raw)
	}
}

func TestDiagramPatchRoundTripAndDefault(t *testing.T) {
	store := newRuntimeConfigTestStore(t)
	ctx := context.Background()

	snap, err := store.Effective(ctx)
	if err != nil {
		t.Fatalf("Effective: %v", err)
	}
	if snap.Diagram.DrawioLayoutMode != DrawioLayoutModeDirect {
		t.Fatalf("default drawio layout mode = %q, want %q", snap.Diagram.DrawioLayoutMode, DrawioLayoutModeDirect)
	}
	if snap.Public().Diagram.DrawioLayoutMode != DrawioLayoutModeDirect {
		t.Fatalf("public default drawio layout mode = %q", snap.Public().Diagram.DrawioLayoutMode)
	}

	mode := " ir_graphviz "
	snap, err = store.UpdateDiagram(ctx, DiagramPatch{DrawioLayoutMode: &mode}, nil)
	if err != nil {
		t.Fatalf("UpdateDiagram: %v", err)
	}
	if snap.Diagram.DrawioLayoutMode != DrawioLayoutModeIRGraphviz {
		t.Fatalf("drawio layout mode = %q, want %q", snap.Diagram.DrawioLayoutMode, DrawioLayoutModeIRGraphviz)
	}

	next, err := store.Effective(ctx)
	if err != nil {
		t.Fatalf("Effective after update: %v", err)
	}
	if next.Public().Diagram.DrawioLayoutMode != DrawioLayoutModeIRGraphviz {
		t.Fatalf("public diagram config = %+v", next.Public().Diagram)
	}

	bad := "graphviz"
	if _, err := store.UpdateDiagram(ctx, DiagramPatch{DrawioLayoutMode: &bad}, nil); err == nil {
		t.Fatalf("UpdateDiagram should reject invalid mode")
	}
}

func newRuntimeConfigTestStore(t *testing.T) *Store {
	t.Helper()
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.AutoMigrate(&models.RuntimeConfig{}); err != nil {
		t.Fatalf("migrate runtime_configs: %v", err)
	}
	return NewStore(db, &config.Config{})
}
