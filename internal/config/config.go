// Package config provides application configuration loading from environment variables.
package config

import (
	"time"

	"github.com/caarlos0/env/v10"
)

// Config holds all application configuration.
type Config struct {
	Server   ServerConfig
	Database DatabaseConfig
	Neo4j    Neo4jConfig
	MinIO    MinIOConfig
	JWT      JWTConfig
	Sandbox  SandboxConfig
	Worker   WorkerConfig
}

// WorkerConfig holds worker configuration.
type WorkerConfig struct {
	Language string `env:"LANGUAGE" envDefault:"go"`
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
	Password string `env:"NEO4J_PASSWORD" envDefault:"neo4jpassword"`
	Database string `env:"NEO4J_DATABASE" envDefault:"neo4j"`
}

// MinIOConfig holds MinIO/S3 connection configuration.
type MinIOConfig struct {
	Endpoint        string        `env:"MINIO_ENDPOINT" envDefault:"localhost:9000"`
	AccessKey       string        `env:"MINIO_ACCESS_KEY" envDefault:"minioadmin"`
	SecretKey       string        `env:"MINIO_SECRET_KEY" envDefault:"minioadmin"`
	Bucket          string        `env:"MINIO_BUCKET" envDefault:"codescalpel"`
	UseSSL          bool          `env:"MINIO_USE_SSL" envDefault:"false"`
	PresignedExpiry time.Duration `env:"MINIO_PRESIGNED_EXPIRY" envDefault:"1h"`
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

// Load loads configuration from environment variables.
func Load() (*Config, error) {
	cfg := &Config{}
	if err := env.Parse(cfg); err != nil {
		return nil, err
	}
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
