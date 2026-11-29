// Package config provides application configuration loading from environment variables.
package config

import (
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/caarlos0/env/v10"
)

var weakSecretLiterals = []string{
	"your-secret-key-change-in-production",
	"your-development-secret-key-change-in-production",
	"dev-secret-change-me",
	"internal-dev-secret-change-me",
	"Admin123456!",
}

const minProductionStorageSecretLength = 12

// Config holds all application configuration.
type Config struct {
	Server        ServerConfig
	Database      DatabaseConfig
	Neo4j         Neo4jConfig
	MinIO         MinIOConfig
	S3            S3Config
	Redis         RedisConfig
	Collab        CollabConfig
	JWT           JWTConfig
	DemoUser      DemoUserConfig
	Sandbox       SandboxConfig
	Worker        WorkerConfig
	Graph         GraphConfig
	Generation    GenerationConfig
	Embedding     EmbeddingConfig
	Observability ObservabilityConfig
	Agent         AgentConfig
}

// AgentConfig holds agent execution settings.
type AgentConfig struct {
	MaxSteps    int           `env:"AGENT_MAX_STEPS" envDefault:"20"`
	StepTimeout time.Duration `env:"AGENT_STEP_TIMEOUT" envDefault:"30s"`
	MaxTimeout  time.Duration `env:"AGENT_MAX_TIMEOUT" envDefault:"5m"`
	// GenerationStepTimeout：生成类工具（generate/modify_diagram_source 等）
	// 的单步预算。其内层 LLM 调用物理上就需要分钟级——deepseek 写带坐标的
	// drawio mxXML 要 60-200s，统一 30s StepTimeout 等于必然超时
	// （真实事故 agent_sessions aa1f9a90 步骤 3/4/7）。
	GenerationStepTimeout time.Duration `env:"AGENT_GENERATION_STEP_TIMEOUT" envDefault:"240s"`
	// DrawMaxTimeout：draw surface 的会话总闸。要装下一次长生成 + 一次修复
	// + 对话轮次；5m 总闸装不下 240s 生成预算。
	DrawMaxTimeout   time.Duration `env:"AGENT_DRAW_MAX_TIMEOUT" envDefault:"10m"`
	TokenBudget      int           `env:"AGENT_TOKEN_BUDGET" envDefault:"0"`          // Per-session token budget (0 = unlimited)
	MaxParallel      int           `env:"AGENT_MAX_PARALLEL" envDefault:"3"`          // Max parallel tool calls per round
	EnableEvaluation bool          `env:"AGENT_ENABLE_EVALUATION" envDefault:"false"` // Enable report quality evaluation
	EvalThreshold    float64       `env:"AGENT_EVAL_THRESHOLD" envDefault:"0.7"`      // Minimum eval score to pass
	MaxEvalRetries   int           `env:"AGENT_MAX_EVAL_RETRIES" envDefault:"2"`      // Max synthesis retries on eval failure
	// Context window management (P0)
	ContextWindowSize    int `env:"AGENT_CONTEXT_WINDOW" envDefault:"200000"` // Model context window in tokens
	ReservedOutputTokens int `env:"AGENT_RESERVED_OUTPUT" envDefault:"20000"` // Tokens reserved for output generation
	// Memory system
	MemoryEnabled  bool   `env:"AGENT_MEMORY_ENABLED" envDefault:"true"`                // Enable file-based memory store
	MemoryBasePath string `env:"AGENT_MEMORY_PATH" envDefault:".code-scalpel/memories"` // Memory storage directory
	// Unified Agent Harness (ADR 0016): QA 已常开（S3 cutover），开关已删除。
}

// EmbeddingConfig holds embedding provider settings for RAG.
type EmbeddingConfig struct {
	Provider       string `env:"EMBEDDING_PROVIDER" envDefault:"siliconflow"`
	Model          string `env:"EMBEDDING_MODEL" envDefault:"BAAI/bge-m3"`
	BaseURL        string `env:"EMBEDDING_BASE_URL" envDefault:"https://api.siliconflow.cn/v1"`
	APIKey         string `env:"EMBEDDING_API_KEY" envDefault:""`
	Dimensions     int    `env:"EMBEDDING_DIMENSIONS" envDefault:"1024"`
	SendDimensions bool   `env:"EMBEDDING_SEND_DIMENSIONS" envDefault:"false"`
}

// Validate ensures Dimensions is a sane pgvector column width.
// pgvector hard limit: 16000 dimensions per column (v0.6+).
func (c EmbeddingConfig) Validate() error {
	if c.Dimensions < 1 || c.Dimensions > 16000 {
		return fmt.Errorf("EMBEDDING_DIMENSIONS must be in [1, 16000], got %d", c.Dimensions)
	}
	return nil
}

// HasEmbeddingCredentials reports whether embedding API credentials are configured.
func (c EmbeddingConfig) HasEmbeddingCredentials() bool {
	return strings.TrimSpace(c.APIKey) != ""
}

// GenerationConfig holds generation provider defaults and secret wiring.
type GenerationConfig struct {
	ExecutorMode        string        `env:"GENERATION_EXECUTOR_MODE" envDefault:"api"`
	DefaultProvider     string        `env:"GENERATION_DEFAULT_PROVIDER" envDefault:"auto"`
	DefaultModel        string        `env:"GENERATION_DEFAULT_MODEL" envDefault:"deepseek-chat"`
	DeepSeekBaseURL     string        `env:"DEEPSEEK_BASE_URL" envDefault:"https://api.deepseek.com"`
	DeepSeekAPIKey      string        `env:"DEEPSEEK_API_KEY" envDefault:""`
	DeepSeekAPIKeyFile  string        `env:"DEEPSEEK_API_KEY_FILE" envDefault:""`
	DeepSeekTimeout     time.Duration `env:"DEEPSEEK_TIMEOUT" envDefault:"90s"`
	DeepSeekMaxTokens   int           `env:"DEEPSEEK_MAX_TOKENS" envDefault:"4000"`
	DeepSeekTemperature float64       `env:"DEEPSEEK_TEMPERATURE" envDefault:"0.2"`

	// Multi-provider credentials (environment variables)
	OpenAIAPIKey  string `env:"PROVIDER_OPENAI_API_KEY" envDefault:""`
	OpenAIModel   string `env:"PROVIDER_OPENAI_MODEL" envDefault:"gpt-4o"`
	OpenAIBaseURL string `env:"PROVIDER_OPENAI_BASE_URL" envDefault:"https://api.openai.com"`

	ClaudeAPIKey  string `env:"PROVIDER_CLAUDE_API_KEY" envDefault:""`
	ClaudeModel   string `env:"PROVIDER_CLAUDE_MODEL" envDefault:"claude-sonnet-4-20250514"`
	ClaudeBaseURL string `env:"PROVIDER_CLAUDE_BASE_URL" envDefault:"https://api.anthropic.com"`

	QwenAPIKey  string `env:"PROVIDER_QWEN_API_KEY" envDefault:""`
	QwenModel   string `env:"PROVIDER_QWEN_MODEL" envDefault:"qwen-max"`
	QwenBaseURL string `env:"PROVIDER_QWEN_BASE_URL" envDefault:"https://dashscope.aliyuncs.com/compatible-mode"`

	MiniMaxAPIKey  string `env:"PROVIDER_MINIMAX_API_KEY" envDefault:""`
	MiniMaxModel   string `env:"PROVIDER_MINIMAX_MODEL" envDefault:"MiniMax-Text-01"`
	MiniMaxBaseURL string `env:"PROVIDER_MINIMAX_BASE_URL" envDefault:"https://api.minimax.chat"`

	GLMAPIKey  string `env:"PROVIDER_GLM_API_KEY" envDefault:""`
	GLMModel   string `env:"PROVIDER_GLM_MODEL" envDefault:"glm-4"`
	GLMBaseURL string `env:"PROVIDER_GLM_BASE_URL" envDefault:"https://open.bigmodel.cn/api/paas"`

	// Custom/self-hosted provider (OpenAI-compatible)
	CustomLLMName    string `env:"CUSTOM_LLM_NAME" envDefault:""`
	CustomLLMAPIKey  string `env:"CUSTOM_LLM_API_KEY" envDefault:""`
	CustomLLMModel   string `env:"CUSTOM_LLM_MODEL" envDefault:""`
	CustomLLMBaseURL string `env:"CUSTOM_LLM_BASE_URL" envDefault:""`
	CustomLLMCtxSize int    `env:"CUSTOM_LLM_CONTEXT_WINDOW" envDefault:"32000"`

	// Per-component provider/model overrides (empty = use default)
	LoopProvider        string `env:"AGENT_LOOP_PROVIDER" envDefault:""`
	LoopModel           string `env:"AGENT_LOOP_MODEL" envDefault:""`
	PlannerProvider     string `env:"AGENT_PLANNER_PROVIDER" envDefault:""`
	PlannerModel        string `env:"AGENT_PLANNER_MODEL" envDefault:""`
	SynthesizerProvider string `env:"AGENT_SYNTHESIZER_PROVIDER" envDefault:""`
	SynthesizerModel    string `env:"AGENT_SYNTHESIZER_MODEL" envDefault:""`
	EvaluatorProvider   string `env:"AGENT_EVALUATOR_PROVIDER" envDefault:""`
	EvaluatorModel      string `env:"AGENT_EVALUATOR_MODEL" envDefault:""`
	RelayProvider       string `env:"AGENT_RELAY_PROVIDER" envDefault:""`
	RelayModel          string `env:"AGENT_RELAY_MODEL" envDefault:""`
}

// ComponentBinding returns the provider and model configured for a given component.
// Empty strings indicate "use default".
func (c GenerationConfig) ComponentBinding(component string) (provider, model string) {
	switch component {
	case "loop":
		return c.LoopProvider, c.LoopModel
	case "planner":
		return c.PlannerProvider, c.PlannerModel
	case "synthesizer":
		return c.SynthesizerProvider, c.SynthesizerModel
	case "evaluator":
		return c.EvaluatorProvider, c.EvaluatorModel
	case "relay":
		return c.RelayProvider, c.RelayModel
	default:
		return "", ""
	}
}

// GraphConfig holds graph query and snapshot tuning configuration.
type GraphConfig struct {
	InsightsCacheTTL                 time.Duration `env:"GRAPH_INSIGHTS_CACHE_TTL" envDefault:"10m"`
	InsightsPrewarmEnabled           bool          `env:"GRAPH_INSIGHTS_PREWARM_ENABLED" envDefault:"true"`
	InsightsPrewarmInterval          time.Duration `env:"GRAPH_INSIGHTS_PREWARM_INTERVAL" envDefault:"30s"`
	InsightsPrewarmProjects          int           `env:"GRAPH_INSIGHTS_PREWARM_PROJECTS" envDefault:"3"`
	InsightsFunctionTopLimit         int           `env:"GRAPH_INSIGHTS_FUNCTION_TOP_LIMIT" envDefault:"120"`
	InsightsBuildOnSuccess           bool          `env:"GRAPH_INSIGHTS_BUILD_ON_SUCCESS_ENABLED" envDefault:"true"`
	InsightsBuildTimeout             time.Duration `env:"GRAPH_INSIGHTS_BUILD_ON_SUCCESS_TIMEOUT" envDefault:"45s"`
	InsightsBuildConcurrency         int           `env:"GRAPH_INSIGHTS_BUILD_ON_SUCCESS_CONCURRENCY" envDefault:"1"`
	LayoutStructuralPackageThreshold int           `env:"GRAPH_LAYOUT_STRUCTURAL_PACKAGE_THRESHOLD" envDefault:"8"`
	// 力导向布局子进程（ADR 0023 修订三 / M1）。取代旧 ELK 摆位。
	// LayoutForcemapNodeCmd：node 可执行；LayoutForcemapScript：CLI 入口（JSON 协议，免 proto）。
	LayoutForcemapNodeCmd string `env:"GRAPH_LAYOUT_FORCEMAP_NODE_CMD" envDefault:"node"`
	LayoutForcemapScript  string `env:"GRAPH_LAYOUT_FORCEMAP_SCRIPT" envDefault:"/opt/layout-forcemap/index.js"`
}

// DemoUserConfig holds optional built-in bootstrap account settings.
type DemoUserConfig struct {
	LoginName   string `env:"DEMO_USER_LOGIN_NAME"`
	Enabled     bool   `env:"DEMO_USER_ENABLED" envDefault:"false"`
	Email       string `env:"DEMO_USER_EMAIL" envDefault:"admin@codescalpel.local"`
	Password    string `env:"DEMO_USER_PASSWORD" envDefault:"Admin123456!"`
	DisplayName string `env:"DEMO_USER_DISPLAY_NAME" envDefault:"Platform Admin"`
}

// WorkerConfig holds worker configuration.
type WorkerConfig struct {
	Mode                           string        `env:"WORKER_MODE" envDefault:"analysis"`
	Language                       string        `env:"LANGUAGE" envDefault:"go"`
	MetricsPort                    int           `env:"WORKER_METRICS_PORT" envDefault:"9091"`
	TracingEnabled                 bool          `env:"CS_TRACING_ENABLED" envDefault:"false"`
	OTLPEndpoint                   string        `env:"OTEL_EXPORTER_OTLP_ENDPOINT" envDefault:""`
	OTLPInsecure                   bool          `env:"OTEL_EXPORTER_OTLP_INSECURE" envDefault:"true"`
	ZipMaxTotalBytes               int64         `env:"WORKER_ZIP_MAX_TOTAL_BYTES" envDefault:"2147483648"`
	ZipMaxFiles                    int           `env:"WORKER_ZIP_MAX_FILES" envDefault:"100000"`
	ZipMaxFileBytes                int64         `env:"WORKER_ZIP_MAX_FILE_BYTES" envDefault:"524288000"`
	ZipMaxRatio                    int64         `env:"WORKER_ZIP_MAX_RATIO" envDefault:"200"`
	PoolMinWorkers                 int           `env:"WORKER_POOL_MIN_WORKERS" envDefault:"1"`
	PoolMaxWorkers                 int           `env:"WORKER_POOL_MAX_WORKERS" envDefault:"4"`
	PoolScaleInterval              time.Duration `env:"WORKER_POOL_SCALE_INTERVAL" envDefault:"5s"`
	GraphWriteMaxConcurrency       int           `env:"GRAPH_WRITE_MAX_CONCURRENCY" envDefault:"4"`
	GraphWriteLockNamespace        int64         `env:"GRAPH_WRITE_LOCK_NAMESPACE" envDefault:"42042"`
	GraphWriteProjectLockNamespace int64         `env:"GRAPH_WRITE_PROJECT_LOCK_NAMESPACE" envDefault:"42043"`
	GraphWriteLockPollInterval     time.Duration `env:"GRAPH_WRITE_LOCK_POLL_INTERVAL" envDefault:"1s"`
	// 增量分析默认开启（P0-1 / GOAL.md 质量基线）：内容零变化的重分析短路为 Skip
	// （只 bump last_seen），任意变化走 Full（与旧行为等价）。PARTIAL 子图增量待 v1.2。
	// 设 CS_INCREMENTAL_ENABLED=false 可退回每次全量重建的旧行为。
	IncrementalEnabled             bool          `env:"CS_INCREMENTAL_ENABLED" envDefault:"true" mapstructure:"incremental_enabled"`
	JavaEngine                     bool          `env:"CS_JAVA_ENGINE" envDefault:"false"`
	JavaEngineSoot                 bool          `env:"CS_JAVA_ENGINE_SOOT" envDefault:"false"`
	RustEngine                     bool          `env:"CS_RUST_ENGINE" envDefault:"false"`
	TypescriptEngine               bool          `env:"CS_TYPESCRIPT_ENGINE" envDefault:"false"`
	JoernEngine                    bool          `env:"CS_JOERN_ENGINE" envDefault:"false"`
	LexiconSymbolFileLimit         int           `env:"LEXICON_SYMBOL_FILE_LIMIT" envDefault:"400"`
	LexiconSymbolTermLimit         int           `env:"LEXICON_SYMBOL_TERM_LIMIT" envDefault:"1200"`
	ArtifactWorkerConcurrency      int           `env:"ARTIFACT_WORKER_CONCURRENCY" envDefault:"4"`
	ArtifactHeartbeatInterval      time.Duration `env:"ARTIFACT_HEARTBEAT_INTERVAL" envDefault:"30s"`
	ArtifactRecoveryInterval       time.Duration `env:"ARTIFACT_RECOVERY_INTERVAL" envDefault:"1m"`
	ArtifactEnrichTimeout          time.Duration `env:"ARTIFACT_ENRICH_TIMEOUT" envDefault:"5m"`
	ArtifactEnrichMaxCandidates    int           `env:"ARTIFACT_ENRICH_MAX_CANDIDATES" envDefault:"5000"`
	ArtifactEnrichDeadlineHeadroom time.Duration `env:"ARTIFACT_ENRICH_DEADLINE_HEADROOM" envDefault:"15s"`
	ArtifactLexiconTimeout         time.Duration `env:"ARTIFACT_LEXICON_TIMEOUT" envDefault:"8m"`
	ArtifactProfileTimeout         time.Duration `env:"ARTIFACT_PROFILE_TIMEOUT" envDefault:"8m"`
	ArtifactDiagramTimeout         time.Duration `env:"ARTIFACT_DIAGRAM_TIMEOUT" envDefault:"5m"`
}

// ServerConfig holds HTTP server configuration.
type ServerConfig struct {
	Port               int      `env:"SERVER_PORT" envDefault:"8080"`
	Environment        string   `env:"ENVIRONMENT" envDefault:"development"`
	CORSAllowedOrigins []string `env:"CORS_ALLOWED_ORIGINS" envSeparator:"," envDefault:"http://localhost:3000"`
	RateLimitBackend   string   `env:"RATE_LIMIT_BACKEND" envDefault:"auto"`
	TracingEnabled     bool     `env:"CS_TRACING_ENABLED" envDefault:"false"`
	OTLPEndpoint       string   `env:"OTEL_EXPORTER_OTLP_ENDPOINT" envDefault:""`
	OTLPInsecure       bool     `env:"OTEL_EXPORTER_OTLP_INSECURE" envDefault:"true"`

	// AdminEmails 是平台管理员白名单（task 202607120521 / R9）。
	//
	// 启动时按此名单幂等对账 users.is_admin：名单内置 true，名单外置 false（**收回**
	// 也生效，避免有人手工改库提权后无人察觉）。
	//
	// 留空 = 没有任何管理员 = 6 条平台全局配置写入端点对所有人 403。这是**故意的
	// fail-closed 默认值**：宁可管理页面暂时不可用，也不能像修复前那样，任何注册用户
	// 都能改写全平台的 LLM API key 与 endpoint。
	//
	// 部署时设 ADMIN_EMAILS=you@example.com 即恢复管理能力。
	AdminEmails []string `env:"ADMIN_EMAILS" envSeparator:"," envDefault:""`
}

// DatabaseConfig holds PostgreSQL connection configuration.
type DatabaseConfig struct {
	Host     string `env:"DB_HOST" envDefault:"localhost"`
	Port     int    `env:"DB_PORT" envDefault:"5432"`
	User     string `env:"DB_USER" envDefault:"postgres"`
	Password string `env:"DB_PASSWORD" envDefault:"postgres"`
	DBName   string `env:"DB_NAME" envDefault:"codescalpel"`
	SSLMode  string `env:"DB_SSLMODE" envDefault:"disable"`
}

// DSN returns the PostgreSQL connection string.
//
// 注意：pgx v5.7.2 的 notRuntimeParams 白名单不含 libpq 的 keepalives_* 参数，
// 会当作 PG runtime parameter 通过 StartupMessage 转发给 PG → SQLSTATE 42704
// 拒绝连接。原 ADR-0005 §4.6.1 的 DSN TCP keepalive 方案在 pgx v5 下不可行。
// NAT idle drop 防护现在依赖 heartbeat goroutine + gorm ConnMaxLifetime。
// TCP socket 层 keepalive 留 follow-up：通过自定义 DialFunc 接 net.Dialer.KeepAlive。
func (c DatabaseConfig) DSN() string {
	return "host=" + c.Host +
		" port=" + itoa(c.Port) +
		" user=" + c.User +
		" password=" + c.Password +
		" dbname=" + c.DBName +
		" sslmode=" + c.SSLMode
}

// Neo4jConfig holds Neo4j connection configuration.
type Neo4jConfig struct {
	URI      string `env:"NEO4J_URI" envDefault:"bolt://localhost:7687"`
	Username string `env:"NEO4J_USERNAME" envDefault:"neo4j"`
	Password string `env:"NEO4J_PASSWORD" envDefault:""`
	Database string `env:"NEO4J_DATABASE" envDefault:"neo4j"`
}

// MinIOConfig holds MinIO/S3 connection configuration.
type MinIOConfig struct {
	Endpoint        string        `env:"MINIO_ENDPOINT" envDefault:"localhost:9000"`
	PublicEndpoint  string        `env:"MINIO_PUBLIC_ENDPOINT" envDefault:""`
	AccessKey       string        `env:"MINIO_ACCESS_KEY" envDefault:"admin"`
	SecretKey       string        `env:"MINIO_SECRET_KEY" envDefault:""`
	Bucket          string        `env:"MINIO_BUCKET" envDefault:"codescalpel"`
	UseSSL          bool          `env:"MINIO_USE_SSL" envDefault:"false"`
	Region          string        `env:"MINIO_REGION" envDefault:"us-east-1"`
	PathStyle       bool          `env:"MINIO_PATH_STYLE" envDefault:"false"`
	PresignedExpiry time.Duration `env:"MINIO_PRESIGNED_EXPIRY" envDefault:"1h"`
}

// CollabConfig holds Hocuspocus collab sidecar configuration.
//
// task 202605241047-space-storage-m2-collab.
type CollabConfig struct {
	// JWTSecret signs the short-lived tokens the browser exchanges for a
	// Hocuspocus WS connection. Must match HOCUSPOCUS_JWT_SECRET on the
	// sidecar.
	JWTSecret string `env:"HOCUSPOCUS_JWT_SECRET" envDefault:""`
	// InternalToken authenticates Hocuspocus → backend webhook calls.
	// Must match INTERNAL_TOKEN on the sidecar.
	InternalToken string `env:"INTERNAL_TOKEN" envDefault:""`
	// TokenTTL bounds how long a browser-issued collab token lives.
	TokenTTL time.Duration `env:"COLLAB_TOKEN_TTL" envDefault:"15m"`
	// PublicEndpoint is the WS URL the browser uses to reach the
	// sidecar (e.g. ws://localhost:1234). Empty = collab disabled.
	PublicEndpoint string `env:"COLLAB_PUBLIC_ENDPOINT" envDefault:""`
}

// RedisConfig holds Redis cache connection configuration.
type RedisConfig struct {
	Endpoint     string        `env:"REDIS_ENDPOINT" envDefault:""`
	Password     string        `env:"REDIS_PASSWORD" envDefault:""`
	DB           int           `env:"REDIS_DB" envDefault:"0"`
	PoolSize     int           `env:"REDIS_POOL_SIZE" envDefault:"50"`
	MinIdleConns int           `env:"REDIS_MIN_IDLE_CONNS" envDefault:"5"`
	DialTimeout  time.Duration `env:"REDIS_DIAL_TIMEOUT" envDefault:"3s"`
	ReadTimeout  time.Duration `env:"REDIS_READ_TIMEOUT" envDefault:"2s"`
	WriteTimeout time.Duration `env:"REDIS_WRITE_TIMEOUT" envDefault:"2s"`
	TTLJitterPct int           `env:"REDIS_TTL_JITTER_PCT" envDefault:"10"`
}

// S3Config holds S3-compatible storage configuration (preferred when set).
type S3Config struct {
	Endpoint  string `env:"S3_ENDPOINT" envDefault:""`
	Bucket    string `env:"S3_BUCKET" envDefault:""`
	AccessKey string `env:"S3_ACCESS_KEY" envDefault:""`
	SecretKey string `env:"S3_SECRET_KEY" envDefault:""`
	Region    string `env:"S3_REGION" envDefault:""`
	Prefix    string `env:"S3_PREFIX" envDefault:""`
	PathStyle bool   `env:"S3_PATH_STYLE" envDefault:"false"`
	Insecure  bool   `env:"S3_INSECURE" envDefault:"false"`
}

// JWTConfig holds JWT authentication configuration.
type JWTConfig struct {
	Secret     string        `env:"JWT_SECRET" envDefault:""`
	Expiration time.Duration `env:"JWT_EXPIRATION" envDefault:"24h"`
	Issuer     string        `env:"JWT_ISSUER" envDefault:"code-scalpel"`
}

// SandboxConfig holds worker sandbox configuration.
type SandboxConfig struct {
	// Mode: "inprocess" or "subprocess". Legacy "process"/"container"/"none" are mapped by sandbox.New.
	Mode string `env:"SANDBOX_MODE" envDefault:"subprocess"`
	// AnalyzeRunnerPath is the analyze-runner binary path used by subprocess mode.
	AnalyzeRunnerPath string `env:"ANALYZE_RUNNER_PATH" envDefault:"/app/analyze-runner"`
	// CPUTimeLimit in seconds (for rlimit)
	CPUTimeLimit int `env:"SANDBOX_CPU_LIMIT" envDefault:"300"`
	// MemoryLimit in bytes (default 2GB)
	MemoryLimit int64 `env:"SANDBOX_MEMORY_LIMIT" envDefault:"2147483648"`
	// FileLimit is max open file descriptors
	FileLimit int `env:"SANDBOX_FILE_LIMIT" envDefault:"1024"`
	// AnalysisTimeout is the max time for a single analysis
	AnalysisTimeout time.Duration `env:"SANDBOX_TIMEOUT" envDefault:"5m"`
}

// ObservabilityConfig holds URLs used by the observability dashboard.
type ObservabilityConfig struct {
	PrometheusURL        string `env:"PROMETHEUS_URL" envDefault:"http://prometheus:9090"`
	PrometheusPort       int    `env:"PROMETHEUS_PUBLIC_PORT" envDefault:"9090"`
	GrafanaPort          int    `env:"GRAFANA_PUBLIC_PORT" envDefault:"3001"`
	Neo4jBrowserPort     int    `env:"NEO4J_BROWSER_PORT" envDefault:"7474"`
	MinIOConsolePort     int    `env:"MINIO_CONSOLE_PORT" envDefault:"9001"`
	GenerationWorkerURL  string `env:"GENERATION_WORKER_URL" envDefault:"http://generation-worker:9094"`
	GenerationWorkerPort int    `env:"GENERATION_WORKER_PUBLIC_PORT" envDefault:"9094"`
}

// Load loads configuration from environment variables.
func Load() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, err
	}
	applyS3Overrides(cfg)
	applyGenerationSecrets(cfg)
	if err := cfg.Embedding.Validate(); err != nil {
		return nil, fmt.Errorf("invalid embedding config: %w", err)
	}
	if err := cfg.ValidateSecurity(); err != nil {
		return nil, fmt.Errorf("invalid security config: %w", err)
	}
	return cfg, nil
}

// ValidateSecurity 对安全敏感默认值做 fail-closed 启动校验。
func (c *Config) ValidateSecurity() error {
	environment := normalizedEnvironment(c.Server.Environment)
	jwtSecret := strings.TrimSpace(c.JWT.Secret)
	hocuspocusSecret := strings.TrimSpace(c.Collab.JWTSecret)
	internalToken := strings.TrimSpace(c.Collab.InternalToken)

	if isWeakSecretLiteral(jwtSecret) {
		return fmt.Errorf("JWT_SECRET uses a known weak default literal")
	}
	if hocuspocusSecret != "" && isWeakSecretLiteral(hocuspocusSecret) {
		return fmt.Errorf("HOCUSPOCUS_JWT_SECRET uses a known weak default literal")
	}
	if internalToken != "" && isWeakSecretLiteral(internalToken) {
		return fmt.Errorf("INTERNAL_TOKEN uses a known weak default literal")
	}

	if environment == "development" {
		if jwtSecret == "" {
			generated, err := generateDevelopmentJWTSecret()
			if err != nil {
				return fmt.Errorf("generate development JWT_SECRET: %w", err)
			}
			c.JWT.Secret = generated
			slog.Warn("JWT_SECRET is empty in development; generated a temporary random secret, existing tokens will expire after restart and production must set JWT_SECRET explicitly")
		}
		return nil
	}

	if environment == "test" {
		return nil
	}

	if jwtSecret == "" {
		return fmt.Errorf("JWT_SECRET is required when ENVIRONMENT=%s", environment)
	}
	if len(jwtSecret) < 32 {
		return fmt.Errorf("JWT_SECRET must be at least 32 bytes when ENVIRONMENT=%s", environment)
	}

	if hocuspocusSecret != "" {
		if len(hocuspocusSecret) < 32 {
			return fmt.Errorf("HOCUSPOCUS_JWT_SECRET must be at least 32 bytes when ENVIRONMENT=%s", environment)
		}
	}
	if internalToken != "" && len(internalToken) < 32 {
		return fmt.Errorf("INTERNAL_TOKEN must be at least 32 bytes when ENVIRONMENT=%s", environment)
	}

	if err := validateProductionStorageSecret("MINIO_SECRET_KEY", c.MinIO.SecretKey, environment); err != nil {
		return err
	}
	if err := validateProductionStorageSecret("NEO4J_PASSWORD", c.Neo4j.Password, environment); err != nil {
		return err
	}

	for _, origin := range c.Server.CORSAllowedOrigins {
		if strings.TrimSpace(origin) == "*" {
			return fmt.Errorf("CORS_ALLOWED_ORIGINS must not contain * when ENVIRONMENT=%s", environment)
		}
	}

	return nil
}

func normalizedEnvironment(environment string) string {
	normalized := strings.ToLower(strings.TrimSpace(environment))
	if normalized == "" {
		return "development"
	}
	return normalized
}

func isWeakSecretLiteral(secret string) bool {
	secret = strings.TrimSpace(secret)
	for _, weak := range weakSecretLiterals {
		if secret == weak {
			return true
		}
	}
	return false
}

func validateProductionStorageSecret(name, secret, environment string) error {
	trimmed := strings.TrimSpace(secret)
	if trimmed == "" {
		return fmt.Errorf("%s is required when ENVIRONMENT=%s", name, environment)
	}
	if isWeakSecretLiteral(trimmed) {
		return fmt.Errorf("%s uses a known weak default literal", name)
	}
	if len(trimmed) < minProductionStorageSecretLength {
		return fmt.Errorf("%s must be at least %d bytes when ENVIRONMENT=%s", name, minProductionStorageSecretLength, environment)
	}
	return nil
}

func generateDevelopmentJWTSecret() (string, error) {
	buf := make([]byte, 48)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(buf), nil
}

// MustLoad loads configuration and panics on error.
func MustLoad() *Config {
	cfg, err := Load()
	if err != nil {
		panic("failed to load config: " + err.Error())
	}
	return cfg
}

func applyS3Overrides(cfg *Config) {
	if strings.TrimSpace(cfg.S3.Endpoint) == "" {
		return
	}

	endpoint, useSSL := parseEndpoint(cfg.S3.Endpoint, !cfg.S3.Insecure)

	cfg.MinIO.Endpoint = endpoint
	cfg.MinIO.PublicEndpoint = cfg.S3.Endpoint
	cfg.MinIO.AccessKey = cfg.S3.AccessKey
	cfg.MinIO.SecretKey = cfg.S3.SecretKey
	cfg.MinIO.Bucket = cfg.S3.Bucket
	cfg.MinIO.UseSSL = useSSL
	cfg.MinIO.Region = cfg.S3.Region
	cfg.MinIO.PathStyle = cfg.S3.PathStyle
}

func applyGenerationSecrets(cfg *Config) {
	if strings.TrimSpace(cfg.Generation.DeepSeekAPIKey) != "" {
		return
	}

	keyFile := strings.TrimSpace(cfg.Generation.DeepSeekAPIKeyFile)
	if keyFile == "" {
		return
	}

	raw, err := os.ReadFile(keyFile)
	if err != nil {
		return
	}

	cfg.Generation.DeepSeekAPIKey = extractGenerationKey(string(raw))
}

func extractGenerationKey(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}

	lines := strings.Split(trimmed, "\n")
	for _, line := range lines {
		value := strings.TrimSpace(line)
		if value == "" || strings.HasPrefix(value, "#") {
			continue
		}

		switch {
		case strings.HasPrefix(value, "DEEPSEEK_API_KEY="):
			return strings.Trim(strings.TrimPrefix(value, "DEEPSEEK_API_KEY="), "\"'")
		case strings.HasPrefix(value, "DEEPSEEK="):
			return strings.Trim(strings.TrimPrefix(value, "DEEPSEEK="), "\"'")
		case !strings.Contains(value, "="):
			return strings.Trim(value, "\"'")
		}
	}

	return ""
}

// HasDeepSeekCredentials reports whether a usable DeepSeek key is configured.
func (c GenerationConfig) HasDeepSeekCredentials() bool {
	return strings.TrimSpace(c.DeepSeekAPIKey) != ""
}

// ResolveProvider returns the effective provider after applying defaults.
func (c GenerationConfig) ResolveProvider(requested string) string {
	provider := strings.ToLower(strings.TrimSpace(requested))
	if provider != "" && provider != "auto" {
		return provider
	}

	defaultProvider := strings.ToLower(strings.TrimSpace(c.DefaultProvider))
	if defaultProvider == "" || defaultProvider == "auto" {
		if c.HasDeepSeekCredentials() {
			return "deepseek"
		}
		return "rule-based"
	}

	return defaultProvider
}

// DefaultModelFor returns the default model name for a resolved provider.
func (c GenerationConfig) DefaultModelFor(provider string) string {
	switch strings.ToLower(strings.TrimSpace(provider)) {
	case "deepseek":
		if model := strings.TrimSpace(c.DefaultModel); model != "" {
			return model
		}
		return "deepseek-chat"
	case "rule-based":
		return "deterministic-markdown-v1"
	default:
		return ""
	}
}

// RunsInAPI reports whether generation execution should be owned by the API process.
func (c GenerationConfig) RunsInAPI() bool {
	mode := strings.ToLower(strings.TrimSpace(c.ExecutorMode))
	return mode == "" || mode == "api"
}

// RunsInWorker reports whether generation execution should be owned by a worker process.
func (c GenerationConfig) RunsInWorker() bool {
	return strings.EqualFold(strings.TrimSpace(c.ExecutorMode), "worker")
}

// NormalizedMode returns the normalized worker mode.
func (c WorkerConfig) NormalizedMode() string {
	mode := strings.ToLower(strings.TrimSpace(c.Mode))
	if mode == "" {
		return "analysis"
	}
	return mode
}

func parseEndpoint(endpoint string, defaultSecure bool) (string, bool) {
	ep := strings.TrimSpace(endpoint)
	if ep == "" {
		return endpoint, defaultSecure
	}

	if !strings.Contains(ep, "://") {
		return ep, defaultSecure
	}

	u, err := url.Parse(ep)
	if err != nil {
		return endpoint, defaultSecure
	}

	host := u.Host
	if host == "" {
		host = u.Path
	}

	secure := defaultSecure
	switch u.Scheme {
	case "https":
		secure = true
	case "http":
		secure = false
	}

	return host, secure
}

// itoa converts int to string without importing strconv.
func itoa(i int) string {
	if i == 0 {
		return "0"
	}
	result := ""
	negative := i < 0
	if negative {
		i = -i
	}
	for i > 0 {
		result = string(rune('0'+i%10)) + result
		i /= 10
	}
	if negative {
		result = "-" + result
	}
	return result
}
