// Package config provides application configuration loading from environment variables.
package config

import (
	"net/url"
	"strings"
	"time"

	"github.com/caarlos0/env/v10"
)

// Config holds all application configuration.
type Config struct {
	Server        ServerConfig
	Database      DatabaseConfig
	Neo4j         Neo4jConfig
	MinIO         MinIOConfig
	S3            S3Config
	JWT           JWTConfig
	DemoUser      DemoUserConfig
	Sandbox       SandboxConfig
	Worker        WorkerConfig
	Graph         GraphConfig
	Observability ObservabilityConfig
}

// GraphConfig holds graph query and snapshot tuning configuration.
type GraphConfig struct {
	InsightsCacheTTL         time.Duration `env:"GRAPH_INSIGHTS_CACHE_TTL" envDefault:"10m"`
	InsightsPrewarmEnabled   bool          `env:"GRAPH_INSIGHTS_PREWARM_ENABLED" envDefault:"true"`
	InsightsPrewarmInterval  time.Duration `env:"GRAPH_INSIGHTS_PREWARM_INTERVAL" envDefault:"30s"`
	InsightsPrewarmProjects  int           `env:"GRAPH_INSIGHTS_PREWARM_PROJECTS" envDefault:"3"`
	InsightsFunctionTopLimit int           `env:"GRAPH_INSIGHTS_FUNCTION_TOP_LIMIT" envDefault:"120"`
	InsightsBuildOnSuccess   bool          `env:"GRAPH_INSIGHTS_BUILD_ON_SUCCESS_ENABLED" envDefault:"true"`
	InsightsBuildTimeout     time.Duration `env:"GRAPH_INSIGHTS_BUILD_ON_SUCCESS_TIMEOUT" envDefault:"45s"`
	InsightsBuildConcurrency int           `env:"GRAPH_INSIGHTS_BUILD_ON_SUCCESS_CONCURRENCY" envDefault:"1"`
}

// DemoUserConfig holds optional built-in bootstrap account settings.
type DemoUserConfig struct {
	Enabled     bool   `env:"DEMO_USER_ENABLED" envDefault:"false"`
	Email       string `env:"DEMO_USER_EMAIL" envDefault:"admin@codescalpel.local"`
	Password    string `env:"DEMO_USER_PASSWORD" envDefault:"Admin123456!"`
	DisplayName string `env:"DEMO_USER_DISPLAY_NAME" envDefault:"Platform Admin"`
}

// WorkerConfig holds worker configuration.
type WorkerConfig struct {
	Language                   string        `env:"LANGUAGE" envDefault:"go"`
	MetricsPort                int           `env:"WORKER_METRICS_PORT" envDefault:"9091"`
	PoolMinWorkers             int           `env:"WORKER_POOL_MIN_WORKERS" envDefault:"1"`
	PoolMaxWorkers             int           `env:"WORKER_POOL_MAX_WORKERS" envDefault:"4"`
	PoolScaleInterval          time.Duration `env:"WORKER_POOL_SCALE_INTERVAL" envDefault:"5s"`
	GraphWriteMaxConcurrency   int           `env:"GRAPH_WRITE_MAX_CONCURRENCY" envDefault:"1"`
	GraphWriteLockNamespace    int64         `env:"GRAPH_WRITE_LOCK_NAMESPACE" envDefault:"42042"`
	GraphWriteLockPollInterval time.Duration `env:"GRAPH_WRITE_LOCK_POLL_INTERVAL" envDefault:"1s"`
}

// ServerConfig holds HTTP server configuration.
type ServerConfig struct {
	Port        int    `env:"SERVER_PORT" envDefault:"8080"`
	Environment string `env:"ENVIRONMENT" envDefault:"development"`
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
	Password string `env:"NEO4J_PASSWORD" envDefault:"Admin123456!"`
	Database string `env:"NEO4J_DATABASE" envDefault:"neo4j"`
}

// MinIOConfig holds MinIO/S3 connection configuration.
type MinIOConfig struct {
	Endpoint        string        `env:"MINIO_ENDPOINT" envDefault:"localhost:9000"`
	PublicEndpoint  string        `env:"MINIO_PUBLIC_ENDPOINT" envDefault:""`
	AccessKey       string        `env:"MINIO_ACCESS_KEY" envDefault:"admin"`
	SecretKey       string        `env:"MINIO_SECRET_KEY" envDefault:"Admin123456!"`
	Bucket          string        `env:"MINIO_BUCKET" envDefault:"codescalpel"`
	UseSSL          bool          `env:"MINIO_USE_SSL" envDefault:"false"`
	Region          string        `env:"MINIO_REGION" envDefault:"us-east-1"`
	PathStyle       bool          `env:"MINIO_PATH_STYLE" envDefault:"false"`
	PresignedExpiry time.Duration `env:"MINIO_PRESIGNED_EXPIRY" envDefault:"1h"`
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
	Secret     string        `env:"JWT_SECRET" envDefault:"your-secret-key-change-in-production"`
	Expiration time.Duration `env:"JWT_EXPIRATION" envDefault:"24h"`
	Issuer     string        `env:"JWT_ISSUER" envDefault:"code-scalpel"`
}

// SandboxConfig holds worker sandbox configuration.
type SandboxConfig struct {
	// Mode: "none", "process", or "container"
	Mode string `env:"SANDBOX_MODE" envDefault:"process"`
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
	PrometheusURL       string `env:"PROMETHEUS_URL" envDefault:"http://prometheus:9090"`
	PrometheusPublicURL string `env:"PROMETHEUS_PUBLIC_URL" envDefault:"http://localhost:9090"`
	GrafanaPublicURL    string `env:"GRAFANA_PUBLIC_URL" envDefault:"http://localhost:3001"`
	Neo4jBrowserURL     string `env:"NEO4J_BROWSER_URL" envDefault:"http://localhost:7474"`
	MinIOConsoleURL     string `env:"MINIO_CONSOLE_URL" envDefault:"http://localhost:9001"`
}

// Load loads configuration from environment variables.
func Load() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, err
	}
	applyS3Overrides(cfg)
	return cfg, nil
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
	if u.Scheme == "https" {
		secure = true
	} else if u.Scheme == "http" {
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
