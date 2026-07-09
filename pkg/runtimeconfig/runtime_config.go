package runtimeconfig

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	"github.com/quboliu/code-scalpel/backend/internal/models"
	generationruntime "github.com/quboliu/code-scalpel/backend/pkg/generation"
)

const AIConfigKey = "ai"

const (
	DrawioLayoutModeDirect     = "direct"
	DrawioLayoutModeIRGraphviz = "ir_graphviz"
)

type Store struct {
	db  *gorm.DB
	env *config.Config
}

func NewStore(db *gorm.DB, env *config.Config) *Store {
	return &Store{db: db, env: env}
}

type Snapshot struct {
	Generation GenerationSettings `json:"generation"`
	Embedding  EmbeddingSettings  `json:"embedding"`
	Vision     VisionSettings     `json:"vision"`
	Diagram    DiagramSettings    `json:"diagram"`
	Source     string             `json:"source"`
	UpdatedAt  *time.Time         `json:"updated_at,omitempty"`
}

type GenerationSettings struct {
	Provider          string  `json:"provider"`
	Model             string  `json:"model"`
	BaseURL           string  `json:"base_url"`
	APIKey            string  `json:"api_key,omitempty"`
	MaxTokens         int     `json:"max_tokens"`
	Temperature       float64 `json:"temperature"`
	Timeout           string  `json:"timeout"`
	ContextWindowSize int     `json:"context_window_size"`
	// Vision force-enables multimodal (image) input for the resolved model.
	// When false, vision is still auto-detected from the model id heuristic.
	Vision bool `json:"vision"`
}

type EmbeddingSettings struct {
	Provider       string `json:"provider"`
	Model          string `json:"model"`
	BaseURL        string `json:"base_url"`
	APIKey         string `json:"api_key,omitempty"`
	Dimensions     int    `json:"dimensions"`
	SendDimensions bool   `json:"send_dimensions"`
}

type VisionSettings struct {
	Provider string `json:"provider"`
	Model    string `json:"model"`
	BaseURL  string `json:"base_url"`
	APIKey   string `json:"api_key,omitempty"`
	Enabled  bool   `json:"enabled"`
}

type DiagramSettings struct {
	DrawioLayoutMode string `json:"drawio_layout_mode"`
}

type PublicSnapshot struct {
	Generation      PublicGenerationSettings `json:"generation"`
	Embedding       PublicEmbeddingSettings  `json:"embedding"`
	Vision          PublicVisionSettings     `json:"vision"`
	Diagram         PublicDiagramSettings    `json:"diagram"`
	VisionAvailable bool                     `json:"vision_available"`
	VisionSource    string                   `json:"vision_source"`
	Source          string                   `json:"source"`
	UpdatedAt       *time.Time               `json:"updated_at,omitempty"`
}

type PublicGenerationSettings struct {
	Provider          string  `json:"provider"`
	Model             string  `json:"model"`
	BaseURL           string  `json:"base_url"`
	APIKeyMasked      string  `json:"api_key_masked"`
	Configured        bool    `json:"configured"`
	MaxTokens         int     `json:"max_tokens"`
	Temperature       float64 `json:"temperature"`
	Timeout           string  `json:"timeout"`
	ContextWindowSize int     `json:"context_window_size"`
	// Vision reports whether the resolved model accepts image input (explicit
	// flag OR model-id heuristic).
	Vision bool `json:"vision"`
}

type PublicEmbeddingSettings struct {
	Provider       string `json:"provider"`
	Model          string `json:"model"`
	BaseURL        string `json:"base_url"`
	APIKeyMasked   string `json:"api_key_masked"`
	Configured     bool   `json:"configured"`
	Dimensions     int    `json:"dimensions"`
	SendDimensions bool   `json:"send_dimensions"`
}

type PublicVisionSettings struct {
	Configured   bool   `json:"configured"`
	Provider     string `json:"provider"`
	Model        string `json:"model"`
	APIKeyMasked string `json:"api_key_masked"`
	Enabled      bool   `json:"enabled"`
}

type PublicDiagramSettings struct {
	DrawioLayoutMode string `json:"drawio_layout_mode"`
}

type persistedConfig struct {
	Generation GenerationSettings `json:"generation"`
	Embedding  EmbeddingSettings  `json:"embedding"`
	Vision     VisionSettings     `json:"vision"`
	Diagram    DiagramSettings    `json:"diagram"`
}

type GenerationPatch struct {
	Provider          *string  `json:"provider"`
	Model             *string  `json:"model"`
	BaseURL           *string  `json:"base_url"`
	APIKey            *string  `json:"api_key"`
	MaxTokens         *int     `json:"max_tokens"`
	Temperature       *float64 `json:"temperature"`
	Timeout           *string  `json:"timeout"`
	ContextWindowSize *int     `json:"context_window_size"`
	Vision            *bool    `json:"vision"`
}

type EmbeddingPatch struct {
	Provider       *string `json:"provider"`
	Model          *string `json:"model"`
	BaseURL        *string `json:"base_url"`
	APIKey         *string `json:"api_key"`
	Dimensions     *int    `json:"dimensions"`
	SendDimensions *bool   `json:"send_dimensions"`
}

type VisionPatch struct {
	Provider *string `json:"provider"`
	Model    *string `json:"model"`
	BaseURL  *string `json:"base_url"`
	APIKey   *string `json:"api_key"`
	Enabled  *bool   `json:"enabled"`
}

type DiagramPatch struct {
	DrawioLayoutMode *string `json:"drawio_layout_mode"`
}

func (s *Store) Effective(ctx context.Context) (Snapshot, error) {
	if s == nil {
		return EnvSnapshot(nil), nil
	}
	base := EnvSnapshot(s.env)
	if s.db == nil {
		return base, nil
	}

	var row models.RuntimeConfig
	err := s.db.WithContext(ctx).Where("key = ?", AIConfigKey).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return base, nil
	}
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "runtime_configs") &&
			strings.Contains(strings.ToLower(err.Error()), "does not exist") {
			return base, nil
		}
		return Snapshot{}, err
	}

	var persisted persistedConfig
	if err := json.Unmarshal([]byte(row.Value), &persisted); err != nil {
		return Snapshot{}, fmt.Errorf("parse runtime ai config: %w", err)
	}
	merged := mergeSnapshot(base, Snapshot{
		Generation: persisted.Generation,
		Embedding:  persisted.Embedding,
		Vision:     persisted.Vision,
		Diagram:    persisted.Diagram,
		Source:     "database",
		UpdatedAt:  &row.UpdatedAt,
	})
	mode, err := NormalizeDrawioLayoutMode(merged.Diagram.DrawioLayoutMode)
	if err != nil {
		return Snapshot{}, err
	}
	merged.Diagram.DrawioLayoutMode = mode
	merged.Source = "database"
	merged.UpdatedAt = &row.UpdatedAt
	return merged, nil
}

func EnvSnapshot(cfg *config.Config) Snapshot {
	if cfg == nil {
		cfg = &config.Config{}
	}

	genProvider := cfg.Generation.ResolveProvider("")
	genModel := cfg.Generation.DefaultModelFor(genProvider)
	genBaseURL := baseURLForGenerationProvider(genProvider, cfg.Generation)
	genKey := apiKeyForGenerationProvider(genProvider, cfg.Generation)
	genTimeout := cfg.Generation.DeepSeekTimeout
	if genTimeout <= 0 {
		genTimeout = 90 * time.Second
	}
	maxTokens := cfg.Generation.DeepSeekMaxTokens
	if maxTokens <= 0 {
		maxTokens = 4000
	}
	temperature := cfg.Generation.DeepSeekTemperature
	if temperature == 0 {
		temperature = 0.2
	}

	embProvider := strings.TrimSpace(cfg.Embedding.Provider)
	if embProvider == "" || strings.EqualFold(embProvider, "openai") {
		embProvider = "siliconflow"
	}
	embModel := strings.TrimSpace(cfg.Embedding.Model)
	if embModel == "" || embModel == "text-embedding-3-small" {
		embModel = "BAAI/bge-m3"
	}
	embBaseURL := strings.TrimRight(strings.TrimSpace(cfg.Embedding.BaseURL), "/")
	if embBaseURL == "" || embBaseURL == "https://api.openai.com/v1" || embBaseURL == "https://api.siliconflow.com/v1" {
		embBaseURL = "https://api.siliconflow.cn/v1"
	}
	dimensions := cfg.Embedding.Dimensions
	if dimensions <= 0 || dimensions == 1536 {
		dimensions = 1024
	}

	return Snapshot{
		Generation: GenerationSettings{
			Provider:          genProvider,
			Model:             genModel,
			BaseURL:           genBaseURL,
			APIKey:            strings.TrimSpace(genKey),
			MaxTokens:         maxTokens,
			Temperature:       temperature,
			Timeout:           genTimeout.String(),
			ContextWindowSize: 128000,
		},
		Embedding: EmbeddingSettings{
			Provider:       embProvider,
			Model:          embModel,
			BaseURL:        embBaseURL,
			APIKey:         strings.TrimSpace(cfg.Embedding.APIKey),
			Dimensions:     dimensions,
			SendDimensions: cfg.Embedding.SendDimensions,
		},
		Vision: VisionSettings{},
		Diagram: DiagramSettings{
			DrawioLayoutMode: DrawioLayoutModeDirect,
		},
		Source: "environment",
	}
}

func (s *Store) UpdateGeneration(ctx context.Context, patch GenerationPatch, updatedBy *uuid.UUID) (Snapshot, error) {
	current, err := s.Effective(ctx)
	if err != nil {
		return Snapshot{}, err
	}
	if patch.Provider != nil {
		current.Generation.Provider = normalizeProvider(*patch.Provider)
	}
	if patch.Model != nil {
		current.Generation.Model = strings.TrimSpace(*patch.Model)
	}
	if patch.BaseURL != nil {
		current.Generation.BaseURL = strings.TrimRight(strings.TrimSpace(*patch.BaseURL), "/")
	}
	if patch.APIKey != nil {
		current.Generation.APIKey = strings.TrimSpace(*patch.APIKey)
	}
	if patch.MaxTokens != nil {
		current.Generation.MaxTokens = *patch.MaxTokens
	}
	if patch.Temperature != nil {
		current.Generation.Temperature = *patch.Temperature
	}
	if patch.Timeout != nil {
		current.Generation.Timeout = strings.TrimSpace(*patch.Timeout)
	}
	if patch.ContextWindowSize != nil {
		current.Generation.ContextWindowSize = *patch.ContextWindowSize
	}
	if patch.Vision != nil {
		current.Generation.Vision = *patch.Vision
	}
	if current.Generation.Model == "" {
		current.Generation.Model = defaultGenerationModel(current.Generation.Provider)
	}
	if current.Generation.BaseURL == "" {
		current.Generation.BaseURL = defaultGenerationBaseURL(current.Generation.Provider)
	}
	if current.Generation.ContextWindowSize <= 0 {
		current.Generation.ContextWindowSize = 128000
	}
	return s.save(ctx, current, updatedBy)
}

func (s *Store) UpdateEmbedding(ctx context.Context, patch EmbeddingPatch, updatedBy *uuid.UUID) (Snapshot, error) {
	current, err := s.Effective(ctx)
	if err != nil {
		return Snapshot{}, err
	}
	if patch.Provider != nil {
		current.Embedding.Provider = normalizeProvider(*patch.Provider)
	}
	if patch.Model != nil {
		current.Embedding.Model = strings.TrimSpace(*patch.Model)
	}
	if patch.BaseURL != nil {
		current.Embedding.BaseURL = strings.TrimRight(strings.TrimSpace(*patch.BaseURL), "/")
	}
	if patch.APIKey != nil {
		current.Embedding.APIKey = strings.TrimSpace(*patch.APIKey)
	}
	if patch.Dimensions != nil {
		current.Embedding.Dimensions = *patch.Dimensions
	}
	if patch.SendDimensions != nil {
		current.Embedding.SendDimensions = *patch.SendDimensions
	}
	if current.Embedding.Provider == "" {
		current.Embedding.Provider = "siliconflow"
	}
	if current.Embedding.Model == "" {
		current.Embedding.Model = "BAAI/bge-m3"
	}
	if current.Embedding.BaseURL == "" {
		current.Embedding.BaseURL = "https://api.siliconflow.cn/v1"
	}
	if current.Embedding.Dimensions <= 0 {
		current.Embedding.Dimensions = 1024
	}
	return s.save(ctx, current, updatedBy)
}

func (s *Store) UpdateVision(ctx context.Context, patch VisionPatch, updatedBy *uuid.UUID) (Snapshot, error) {
	current, err := s.Effective(ctx)
	if err != nil {
		return Snapshot{}, err
	}
	if patch.Provider != nil {
		current.Vision.Provider = normalizeProvider(*patch.Provider)
	}
	if patch.Model != nil {
		current.Vision.Model = strings.TrimSpace(*patch.Model)
	}
	if patch.BaseURL != nil {
		current.Vision.BaseURL = strings.TrimRight(strings.TrimSpace(*patch.BaseURL), "/")
	}
	if patch.APIKey != nil {
		current.Vision.APIKey = strings.TrimSpace(*patch.APIKey)
	}
	if patch.Enabled != nil {
		current.Vision.Enabled = *patch.Enabled
	}
	return s.save(ctx, current, updatedBy)
}

func (s *Store) UpdateDiagram(ctx context.Context, patch DiagramPatch, updatedBy *uuid.UUID) (Snapshot, error) {
	current, err := s.Effective(ctx)
	if err != nil {
		return Snapshot{}, err
	}
	if patch.DrawioLayoutMode != nil {
		mode, err := NormalizeDrawioLayoutMode(*patch.DrawioLayoutMode)
		if err != nil {
			return Snapshot{}, err
		}
		current.Diagram.DrawioLayoutMode = mode
	}
	if current.Diagram.DrawioLayoutMode == "" {
		current.Diagram.DrawioLayoutMode = DrawioLayoutModeDirect
	}
	return s.save(ctx, current, updatedBy)
}

func (s *Store) ResolveGeneration(ctx context.Context, requestedProvider, requestedModel string) (generationruntime.RuntimeGenerationSelection, error) {
	if strings.EqualFold(strings.TrimSpace(requestedProvider), "rule-based") {
		model := strings.TrimSpace(requestedModel)
		if model == "" {
			model = "deterministic-markdown-v1"
		}
		return generationruntime.RuntimeGenerationSelection{
			Provider:   "rule-based",
			Model:      model,
			Configured: true,
		}, nil
	}

	snap, err := s.Effective(ctx)
	if err != nil {
		return generationruntime.RuntimeGenerationSelection{}, err
	}
	provider := normalizeProvider(snap.Generation.Provider)
	if provider == "" {
		provider = "deepseek"
	}
	model := strings.TrimSpace(snap.Generation.Model)
	if model == "" {
		model = defaultGenerationModel(provider)
	}
	if provider == "rule-based" {
		if model == "" {
			model = "deterministic-markdown-v1"
		}
		return generationruntime.RuntimeGenerationSelection{
			Provider:   "rule-based",
			Model:      model,
			Configured: true,
		}, nil
	}
	return generationruntime.RuntimeGenerationSelection{
		Provider:   provider,
		Model:      model,
		Configured: strings.TrimSpace(snap.Generation.APIKey) != "",
	}, nil
}

func (s *Store) save(ctx context.Context, snap Snapshot, updatedBy *uuid.UUID) (Snapshot, error) {
	if s == nil || s.db == nil {
		return Snapshot{}, errors.New("runtime config store is not configured")
	}
	mode, err := NormalizeDrawioLayoutMode(snap.Diagram.DrawioLayoutMode)
	if err != nil {
		return Snapshot{}, err
	}
	snap.Diagram.DrawioLayoutMode = mode
	value, err := json.Marshal(persistedConfig{Generation: snap.Generation, Embedding: snap.Embedding, Vision: snap.Vision, Diagram: snap.Diagram})
	if err != nil {
		return Snapshot{}, err
	}
	row := models.RuntimeConfig{Key: AIConfigKey, Value: string(value), UpdatedBy: updatedBy}
	if err := s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns: []clause.Column{{Name: "key"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"value",
			"updated_by",
			"updated_at",
		}),
	}).Create(&row).Error; err != nil {
		return Snapshot{}, err
	}
	return s.Effective(ctx)
}

func (snap Snapshot) Public() PublicSnapshot {
	_, _, _, _, visionAvailable, visionSource := snap.ResolveVision()
	return PublicSnapshot{
		Generation: PublicGenerationSettings{
			Provider:          snap.Generation.Provider,
			Model:             snap.Generation.Model,
			BaseURL:           snap.Generation.BaseURL,
			APIKeyMasked:      MaskSecret(snap.Generation.APIKey),
			Configured:        strings.TrimSpace(snap.Generation.APIKey) != "",
			MaxTokens:         snap.Generation.MaxTokens,
			Temperature:       snap.Generation.Temperature,
			Timeout:           snap.Generation.Timeout,
			ContextWindowSize: snap.Generation.ContextWindowSize,
			Vision:            snap.GenerationSupportsVision(),
		},
		Embedding: PublicEmbeddingSettings{
			Provider:       snap.Embedding.Provider,
			Model:          snap.Embedding.Model,
			BaseURL:        snap.Embedding.BaseURL,
			APIKeyMasked:   MaskSecret(snap.Embedding.APIKey),
			Configured:     strings.TrimSpace(snap.Embedding.APIKey) != "",
			Dimensions:     snap.Embedding.Dimensions,
			SendDimensions: snap.Embedding.SendDimensions,
		},
		Vision: PublicVisionSettings{
			Configured:   strings.TrimSpace(snap.Vision.APIKey) != "",
			Provider:     snap.Vision.Provider,
			Model:        snap.Vision.Model,
			APIKeyMasked: MaskSecret(snap.Vision.APIKey),
			Enabled:      snap.Vision.Enabled,
		},
		Diagram: PublicDiagramSettings{
			DrawioLayoutMode: normalizeDrawioLayoutModeOrDefault(snap.Diagram.DrawioLayoutMode),
		},
		VisionAvailable: visionAvailable,
		VisionSource:    visionSource,
		Source:          snap.Source,
		UpdatedAt:       snap.UpdatedAt,
	}
}

func MaskSecret(secret string) string {
	secret = strings.TrimSpace(secret)
	if secret == "" {
		return ""
	}
	if len(secret) <= 8 {
		return "****"
	}
	return secret[:4] + "****" + secret[len(secret)-4:]
}

func mergeSnapshot(base Snapshot, override Snapshot) Snapshot {
	if override.Generation.Provider != "" {
		base.Generation.Provider = override.Generation.Provider
	}
	if override.Generation.Model != "" {
		base.Generation.Model = override.Generation.Model
	}
	if override.Generation.BaseURL != "" {
		base.Generation.BaseURL = override.Generation.BaseURL
	}
	if override.Generation.APIKey != "" {
		base.Generation.APIKey = override.Generation.APIKey
	}
	if override.Generation.MaxTokens > 0 {
		base.Generation.MaxTokens = override.Generation.MaxTokens
	}
	if override.Generation.Temperature > 0 {
		base.Generation.Temperature = override.Generation.Temperature
	}
	if override.Generation.Timeout != "" {
		base.Generation.Timeout = override.Generation.Timeout
	}
	if override.Generation.ContextWindowSize > 0 {
		base.Generation.ContextWindowSize = override.Generation.ContextWindowSize
	}
	if override.Generation.Vision {
		base.Generation.Vision = true
	}
	if override.Embedding.Provider != "" {
		base.Embedding.Provider = override.Embedding.Provider
	}
	if override.Embedding.Model != "" {
		base.Embedding.Model = override.Embedding.Model
	}
	if override.Embedding.BaseURL != "" {
		base.Embedding.BaseURL = override.Embedding.BaseURL
	}
	if override.Embedding.APIKey != "" {
		base.Embedding.APIKey = override.Embedding.APIKey
	}
	if override.Embedding.Dimensions > 0 {
		base.Embedding.Dimensions = override.Embedding.Dimensions
	}
	base.Embedding.SendDimensions = override.Embedding.SendDimensions
	if override.Vision.Provider != "" {
		base.Vision.Provider = override.Vision.Provider
	}
	if override.Vision.Model != "" {
		base.Vision.Model = override.Vision.Model
	}
	if override.Vision.BaseURL != "" {
		base.Vision.BaseURL = override.Vision.BaseURL
	}
	if override.Vision.APIKey != "" {
		base.Vision.APIKey = override.Vision.APIKey
	}
	if override.Vision.Enabled {
		base.Vision.Enabled = true
	}
	if override.Diagram.DrawioLayoutMode != "" {
		base.Diagram.DrawioLayoutMode = normalizeDrawioLayoutModeOrDefault(override.Diagram.DrawioLayoutMode)
	}
	if base.Diagram.DrawioLayoutMode == "" {
		base.Diagram.DrawioLayoutMode = DrawioLayoutModeDirect
	}
	return base
}

func NormalizeDrawioLayoutMode(mode string) (string, error) {
	mode = strings.ToLower(strings.TrimSpace(mode))
	if mode == "" {
		return DrawioLayoutModeDirect, nil
	}
	switch mode {
	case DrawioLayoutModeDirect, DrawioLayoutModeIRGraphviz:
		return mode, nil
	default:
		return "", fmt.Errorf("drawio_layout_mode must be one of %q or %q", DrawioLayoutModeDirect, DrawioLayoutModeIRGraphviz)
	}
}

func normalizeDrawioLayoutModeOrDefault(mode string) string {
	normalized, err := NormalizeDrawioLayoutMode(mode)
	if err != nil {
		return DrawioLayoutModeDirect
	}
	return normalized
}

func (snap Snapshot) NewCompletionProvider() generationruntime.CompletionProvider {
	gen := snap.Generation
	if strings.TrimSpace(gen.APIKey) == "" {
		return nil
	}
	provider := normalizeProvider(gen.Provider)
	model := strings.TrimSpace(gen.Model)
	if model == "" {
		model = defaultGenerationModel(provider)
	}
	baseURL := strings.TrimRight(strings.TrimSpace(gen.BaseURL), "/")
	if baseURL == "" {
		baseURL = defaultGenerationBaseURL(provider)
	}
	timeout := parseDurationOrDefault(gen.Timeout, 90*time.Second)
	maxTokens := gen.MaxTokens
	if maxTokens <= 0 {
		maxTokens = 4000
	}
	temperature := gen.Temperature
	if temperature == 0 {
		temperature = 0.2
	}
	ctxSize := gen.ContextWindowSize
	if ctxSize <= 0 {
		ctxSize = 128000
	}

	cfg := generationruntime.OpenAIClientConfig{
		Name:              provider,
		BaseURL:           baseURL,
		APIKey:            gen.APIKey,
		Model:             model,
		MaxTokens:         maxTokens,
		Temperature:       temperature,
		Timeout:           timeout,
		ContextWindowSize: ctxSize,
	}

	switch provider {
	case "openai":
		return generationruntime.NewOpenAIClient(cfg)
	case "qwen":
		return generationruntime.NewQwenClient(cfg)
	case "minimax":
		return generationruntime.NewMiniMaxClient(cfg)
	case "glm":
		return generationruntime.NewGLMClient(cfg)
	default:
		return generationruntime.NewOpenAICompatibleClient(cfg)
	}
}

func (snap Snapshot) NewEmbeddingProvider() generationruntime.EmbeddingProvider {
	emb := snap.Embedding
	if strings.TrimSpace(emb.APIKey) == "" {
		return nil
	}
	cfg := config.EmbeddingConfig{
		Provider:       emb.Provider,
		Model:          emb.Model,
		BaseURL:        strings.TrimRight(strings.TrimSpace(emb.BaseURL), "/"),
		APIKey:         emb.APIKey,
		Dimensions:     emb.Dimensions,
		SendDimensions: emb.SendDimensions,
	}
	if cfg.Provider == "" {
		cfg.Provider = "siliconflow"
	}
	if cfg.Model == "" {
		cfg.Model = "BAAI/bge-m3"
	}
	if cfg.BaseURL == "" {
		cfg.BaseURL = "https://api.siliconflow.cn/v1"
	}
	if cfg.Dimensions <= 0 {
		cfg.Dimensions = 1024
	}
	return generationruntime.NewOpenAIEmbeddingClient(cfg)
}

func NewVisionCompletionProvider(provider, model, baseURL, apiKey string) generationruntime.FunctionCallingProvider {
	provider = normalizeProvider(provider)
	baseURL = strings.TrimRight(strings.TrimSpace(baseURL), "/")
	cfg := generationruntime.OpenAIClientConfig{
		Name:        provider,
		BaseURL:     baseURL,
		APIKey:      strings.TrimSpace(apiKey),
		Model:       strings.TrimSpace(model),
		MaxTokens:   512,
		Temperature: 0.1,
		Timeout:     60 * time.Second,
	}
	switch provider {
	case "openai":
		return generationruntime.NewOpenAIClient(cfg)
	case "qwen":
		return generationruntime.NewQwenClient(cfg)
	case "minimax":
		return generationruntime.NewMiniMaxClient(cfg)
	case "glm":
		return generationruntime.NewGLMClient(cfg)
	default:
		return generationruntime.NewOpenAICompatibleClient(cfg)
	}
}

func baseURLForGenerationProvider(provider string, cfg config.GenerationConfig) string {
	switch normalizeProvider(provider) {
	case "deepseek":
		if cfg.DeepSeekBaseURL != "" {
			return strings.TrimRight(cfg.DeepSeekBaseURL, "/")
		}
		return "https://api.deepseek.com"
	case "openai":
		return strings.TrimRight(cfg.OpenAIBaseURL, "/")
	case "qwen":
		return strings.TrimRight(cfg.QwenBaseURL, "/")
	case "minimax":
		return strings.TrimRight(cfg.MiniMaxBaseURL, "/")
	case "glm":
		return strings.TrimRight(cfg.GLMBaseURL, "/")
	case "custom":
		return strings.TrimRight(cfg.CustomLLMBaseURL, "/")
	default:
		if cfg.CustomLLMBaseURL != "" {
			return strings.TrimRight(cfg.CustomLLMBaseURL, "/")
		}
		return defaultGenerationBaseURL(provider)
	}
}

func apiKeyForGenerationProvider(provider string, cfg config.GenerationConfig) string {
	switch normalizeProvider(provider) {
	case "deepseek":
		return cfg.DeepSeekAPIKey
	case "openai":
		return cfg.OpenAIAPIKey
	case "qwen":
		return cfg.QwenAPIKey
	case "minimax":
		return cfg.MiniMaxAPIKey
	case "glm":
		return cfg.GLMAPIKey
	case "custom":
		return cfg.CustomLLMAPIKey
	default:
		return cfg.DeepSeekAPIKey
	}
}

func defaultGenerationModel(provider string) string {
	switch normalizeProvider(provider) {
	case "deepseek":
		return "deepseek-chat"
	case "openai":
		return "gpt-4o"
	case "qwen":
		return "qwen-max"
	case "minimax":
		return "MiniMax-Text-01"
	case "glm":
		return "glm-4"
	default:
		return ""
	}
}

func defaultGenerationBaseURL(provider string) string {
	switch normalizeProvider(provider) {
	case "deepseek":
		return "https://api.deepseek.com"
	case "openai":
		return "https://api.openai.com"
	case "qwen":
		return "https://dashscope.aliyuncs.com/compatible-mode"
	case "minimax":
		return "https://api.minimax.chat"
	case "glm":
		return "https://open.bigmodel.cn/api/paas"
	default:
		return ""
	}
}

func normalizeProvider(provider string) string {
	return strings.ToLower(strings.TrimSpace(provider))
}

func parseDurationOrDefault(raw string, fallback time.Duration) time.Duration {
	if parsed, err := time.ParseDuration(strings.TrimSpace(raw)); err == nil && parsed > 0 {
		return parsed
	}
	return fallback
}

// visionModelMarkers are case-insensitive substrings of model ids that are
// known to accept image input. Used as a heuristic fallback when the explicit
// Generation.Vision flag is not set.
var visionModelMarkers = []string{
	"gpt-4o", "gpt-4.1", "gpt-4-vision", "gpt-4-turbo", "o4-", "chatgpt-4o", "gpt-5",
	"claude-3", "claude-sonnet-4", "claude-opus-4", "claude-haiku-4", "sonnet-4", "opus-4",
	"gemini",
	"qwen-vl", "qwen2-vl", "qwen2.5-vl", "qwen-vl-max", "qwen-vl-plus", "qvq",
	"glm-4v", "glm-4.1v", "cogvlm",
	"deepseek-vl",
	"llava", "pixtral", "internvl", "minicpm-v", "step-1v", "yi-vision", "grok-vision", "grok-4", "grok-2-vision",
}

// ModelSupportsVision reports whether the given model id is heuristically
// known to accept image input.
func ModelSupportsVision(model string) bool {
	m := strings.ToLower(strings.TrimSpace(model))
	if m == "" {
		return false
	}
	for _, marker := range visionModelMarkers {
		if strings.Contains(m, marker) {
			return true
		}
	}
	return false
}

// GenerationSupportsVision reports whether the resolved generation model can
// accept image input: the explicit Vision flag OR the model-id heuristic.
func (snap Snapshot) GenerationSupportsVision() bool {
	if snap.Generation.Vision {
		return true
	}
	return ModelSupportsVision(snap.Generation.Model)
}

func (snap Snapshot) ResolveVision() (provider, model, baseURL, apiKey string, available bool, source string) {
	if snap.GenerationSupportsVision() {
		return snap.Generation.Provider,
			snap.Generation.Model,
			snap.Generation.BaseURL,
			snap.Generation.APIKey,
			true,
			"generation"
	}
	if snap.Vision.Enabled &&
		strings.TrimSpace(snap.Vision.Model) != "" &&
		strings.TrimSpace(snap.Vision.BaseURL) != "" &&
		strings.TrimSpace(snap.Vision.APIKey) != "" {
		return snap.Vision.Provider,
			snap.Vision.Model,
			snap.Vision.BaseURL,
			snap.Vision.APIKey,
			true,
			"vision_aux"
	}
	return "", "", "", "", false, ""
}

// ResolvedGenerationModel returns the effective generation model id (after
// applying provider defaults). Returns "" if the config cannot be loaded.
func (s *Store) ResolvedGenerationModel(ctx context.Context) string {
	snap, err := s.Effective(ctx)
	if err != nil {
		return ""
	}
	model := strings.TrimSpace(snap.Generation.Model)
	if model == "" {
		model = defaultGenerationModel(snap.Generation.Provider)
	}
	return model
}

// SupportsVision reports whether the effective generation model accepts image
// input. Returns false if the config cannot be loaded.
func (s *Store) SupportsVision(ctx context.Context) bool {
	snap, err := s.Effective(ctx)
	if err != nil {
		return false
	}
	return snap.GenerationSupportsVision()
}
