package config

import (
	"os"
	"strings"
	"testing"
	"time"
)

// P0-1：增量分析默认开启（GOAL.md 质量基线；旧默认 false 已翻转为 true）。
func TestWorkerIncrementalEnabledDefaultTrue(t *testing.T) {
	setSecurityLoadEnv(t)
	restoreEnv(t, "CS_INCREMENTAL_ENABLED")
	os.Unsetenv("CS_INCREMENTAL_ENABLED")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Worker.IncrementalEnabled {
		t.Fatal("Worker.IncrementalEnabled = false, want default true (P0-1)")
	}
}

// 退回旧全量重建行为：CS_INCREMENTAL_ENABLED=false。
func TestWorkerIncrementalEnabledEnvFalse(t *testing.T) {
	setSecurityLoadEnv(t)
	t.Setenv("CS_INCREMENTAL_ENABLED", "false")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Worker.IncrementalEnabled {
		t.Fatal("Worker.IncrementalEnabled = true, want false when env=false")
	}
}

func TestWorkerIncrementalEnabledEnvTrue(t *testing.T) {
	setSecurityLoadEnv(t)
	t.Setenv("CS_INCREMENTAL_ENABLED", "true")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Worker.IncrementalEnabled {
		t.Fatal("Worker.IncrementalEnabled = false, want true")
	}
}

func TestWorkerEngineFlagsDefaultFalse(t *testing.T) {
	setSecurityLoadEnv(t)
	restoreEnv(t, "CS_JAVA_ENGINE")
	restoreEnv(t, "CS_RUST_ENGINE")
	restoreEnv(t, "CS_TYPESCRIPT_ENGINE")
	os.Unsetenv("CS_JAVA_ENGINE")
	os.Unsetenv("CS_RUST_ENGINE")
	os.Unsetenv("CS_TYPESCRIPT_ENGINE")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Worker.JavaEngine {
		t.Fatal("Worker.JavaEngine = true, want default false")
	}
	if cfg.Worker.RustEngine {
		t.Fatal("Worker.RustEngine = true, want default false")
	}
	if cfg.Worker.TypescriptEngine {
		t.Fatal("Worker.TypescriptEngine = true, want default false")
	}
}

func TestWorkerEngineFlagsEnvTrue(t *testing.T) {
	setSecurityLoadEnv(t)
	t.Setenv("CS_JAVA_ENGINE", "true")
	t.Setenv("CS_RUST_ENGINE", "true")
	t.Setenv("CS_TYPESCRIPT_ENGINE", "true")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Worker.JavaEngine {
		t.Fatal("Worker.JavaEngine = false, want true")
	}
	if !cfg.Worker.RustEngine {
		t.Fatal("Worker.RustEngine = false, want true")
	}
	if !cfg.Worker.TypescriptEngine {
		t.Fatal("Worker.TypescriptEngine = false, want true")
	}
}

func TestWorkerArtifactTimeoutDefaultsAreBounded(t *testing.T) {
	setSecurityLoadEnv(t)
	for _, key := range []string{
		"ARTIFACT_ENRICH_TIMEOUT",
		"ARTIFACT_ENRICH_MAX_CANDIDATES",
		"ARTIFACT_ENRICH_DEADLINE_HEADROOM",
		"ARTIFACT_LEXICON_TIMEOUT",
		"ARTIFACT_PROFILE_TIMEOUT",
		"ARTIFACT_DIAGRAM_TIMEOUT",
	} {
		restoreEnv(t, key)
		os.Unsetenv(key)
	}

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Worker.ArtifactEnrichTimeout != 5*time.Minute {
		t.Fatalf("ArtifactEnrichTimeout = %s, want 5m", cfg.Worker.ArtifactEnrichTimeout)
	}
	if cfg.Worker.ArtifactEnrichMaxCandidates != 5000 {
		t.Fatalf("ArtifactEnrichMaxCandidates = %d, want 5000", cfg.Worker.ArtifactEnrichMaxCandidates)
	}
	if cfg.Worker.ArtifactEnrichDeadlineHeadroom != 15*time.Second {
		t.Fatalf("ArtifactEnrichDeadlineHeadroom = %s, want 15s", cfg.Worker.ArtifactEnrichDeadlineHeadroom)
	}
	if cfg.Worker.ArtifactLexiconTimeout != 8*time.Minute {
		t.Fatalf("ArtifactLexiconTimeout = %s, want 8m", cfg.Worker.ArtifactLexiconTimeout)
	}
	if cfg.Worker.ArtifactProfileTimeout != 8*time.Minute {
		t.Fatalf("ArtifactProfileTimeout = %s, want 8m", cfg.Worker.ArtifactProfileTimeout)
	}
	if cfg.Worker.ArtifactDiagramTimeout != 5*time.Minute {
		t.Fatalf("ArtifactDiagramTimeout = %s, want 5m", cfg.Worker.ArtifactDiagramTimeout)
	}
}

func TestTracingConfigDefaults(t *testing.T) {
	setSecurityLoadEnv(t)
	for _, key := range []string{
		"CS_TRACING_ENABLED",
		"OTEL_EXPORTER_OTLP_ENDPOINT",
		"OTEL_EXPORTER_OTLP_INSECURE",
	} {
		restoreEnv(t, key)
		os.Unsetenv(key)
	}

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Server.TracingEnabled || cfg.Worker.TracingEnabled {
		t.Fatal("TracingEnabled default = true, want false")
	}
	if cfg.Server.OTLPEndpoint != "" || cfg.Worker.OTLPEndpoint != "" {
		t.Fatalf("OTLPEndpoint default = (%q, %q), want empty", cfg.Server.OTLPEndpoint, cfg.Worker.OTLPEndpoint)
	}
	if !cfg.Server.OTLPInsecure || !cfg.Worker.OTLPInsecure {
		t.Fatal("OTLPInsecure default = false, want true")
	}
}

func TestTracingConfigEnv(t *testing.T) {
	setSecurityLoadEnv(t)
	t.Setenv("CS_TRACING_ENABLED", "true")
	t.Setenv("OTEL_EXPORTER_OTLP_ENDPOINT", "localhost:4317")
	t.Setenv("OTEL_EXPORTER_OTLP_INSECURE", "false")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if !cfg.Server.TracingEnabled || !cfg.Worker.TracingEnabled {
		t.Fatal("TracingEnabled env = false, want true")
	}
	if cfg.Server.OTLPEndpoint != "localhost:4317" || cfg.Worker.OTLPEndpoint != "localhost:4317" {
		t.Fatalf("OTLPEndpoint env = (%q, %q), want localhost:4317", cfg.Server.OTLPEndpoint, cfg.Worker.OTLPEndpoint)
	}
	if cfg.Server.OTLPInsecure || cfg.Worker.OTLPInsecure {
		t.Fatal("OTLPInsecure env = true, want false")
	}
}

func TestGenerationSecretFileHasNoImplicitRepositoryDefault(t *testing.T) {
	setSecurityLoadEnv(t)
	for _, key := range []string{"DEEPSEEK_API_KEY", "DEEPSEEK_API_KEY_FILE"} {
		restoreEnv(t, key)
		os.Unsetenv(key)
	}

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Generation.DeepSeekAPIKeyFile != "" {
		t.Fatalf("DeepSeekAPIKeyFile = %q, want empty explicit-only default", cfg.Generation.DeepSeekAPIKeyFile)
	}
	if cfg.Generation.DeepSeekAPIKey != "" {
		t.Fatal("DeepSeekAPIKey loaded without an explicit environment value or file")
	}
}

func TestGenerationSecretFileLoadsWhenExplicit(t *testing.T) {
	setSecurityLoadEnv(t)
	secretFile := t.TempDir() + "/api-key"
	if err := os.WriteFile(secretFile, []byte("DEEPSEEK=test-explicit-key\n"), 0o600); err != nil {
		t.Fatalf("WriteFile() error = %v", err)
	}
	t.Setenv("DEEPSEEK_API_KEY", "")
	t.Setenv("DEEPSEEK_API_KEY_FILE", secretFile)

	cfg, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if cfg.Generation.DeepSeekAPIKeyFile != secretFile {
		t.Fatalf("DeepSeekAPIKeyFile = %q, want %q", cfg.Generation.DeepSeekAPIKeyFile, secretFile)
	}
	if cfg.Generation.DeepSeekAPIKey != "test-explicit-key" {
		t.Fatalf("DeepSeekAPIKey = %q, want explicit file value", cfg.Generation.DeepSeekAPIKey)
	}
}

func TestValidateSecurity(t *testing.T) {
	strongSecret := strings.Repeat("s", 32)
	strongStorageSecret := "storage-secret-strong"

	tests := []struct {
		name          string
		cfg           Config
		wantErr       bool
		wantGenerated bool
	}{
		{
			name: "weak jwt rejected in development",
			cfg: Config{
				Server: ServerConfig{Environment: "development"},
				JWT:    JWTConfig{Secret: "your-secret-key-change-in-production"},
			},
			wantErr: true,
		},
		{
			name: "development empty jwt generates temporary secret",
			cfg: Config{
				Server: ServerConfig{Environment: "development"},
			},
			wantGenerated: true,
		},
		{
			name: "weak hocuspocus secret rejected in development",
			cfg: Config{
				Server: ServerConfig{Environment: "development"},
				JWT:    JWTConfig{Secret: strongSecret},
				Collab: CollabConfig{JWTSecret: "dev-secret-change-me"},
			},
			wantErr: true,
		},
		{
			name: "production empty jwt rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
			},
			wantErr: true,
		},
		{
			name: "production short jwt rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: "short"},
			},
			wantErr: true,
		},
		{
			name: "production weak hocuspocus secret rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				Collab: CollabConfig{JWTSecret: "dev-secret-change-me"},
			},
			wantErr: true,
		},
		{
			name: "production short hocuspocus secret rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				Collab: CollabConfig{JWTSecret: "short"},
			},
			wantErr: true,
		},
		{
			name: "weak internal token rejected in development",
			cfg: Config{
				Server: ServerConfig{Environment: "development"},
				JWT:    JWTConfig{Secret: strongSecret},
				Collab: CollabConfig{InternalToken: "internal-dev-secret-change-me"},
			},
			wantErr: true,
		},
		{
			name: "production short internal token rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				Collab: CollabConfig{InternalToken: "short"},
			},
			wantErr: true,
		},
		{
			name: "production wildcard cors rejected",
			cfg: Config{
				Server: ServerConfig{
					Environment:        "production",
					CORSAllowedOrigins: []string{"https://app.example.com", "*"},
				},
				JWT:   JWTConfig{Secret: strongSecret},
				MinIO: MinIOConfig{SecretKey: strongStorageSecret},
				Neo4j: Neo4jConfig{Password: strongStorageSecret},
			},
			wantErr: true,
		},
		{
			name: "production empty minio secret rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				Neo4j:  Neo4jConfig{Password: strongStorageSecret},
			},
			wantErr: true,
		},
		{
			name: "production weak minio secret rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				MinIO:  MinIOConfig{SecretKey: "Admin123456!"},
				Neo4j:  Neo4jConfig{Password: strongStorageSecret},
			},
			wantErr: true,
		},
		{
			name: "production short minio secret rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				MinIO:  MinIOConfig{SecretKey: "short"},
				Neo4j:  Neo4jConfig{Password: strongStorageSecret},
			},
			wantErr: true,
		},
		{
			name: "production empty neo4j password rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				MinIO:  MinIOConfig{SecretKey: strongStorageSecret},
			},
			wantErr: true,
		},
		{
			name: "production weak neo4j password rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				MinIO:  MinIOConfig{SecretKey: strongStorageSecret},
				Neo4j:  Neo4jConfig{Password: "Admin123456!"},
			},
			wantErr: true,
		},
		{
			name: "production short neo4j password rejected",
			cfg: Config{
				Server: ServerConfig{Environment: "production"},
				JWT:    JWTConfig{Secret: strongSecret},
				MinIO:  MinIOConfig{SecretKey: strongStorageSecret},
				Neo4j:  Neo4jConfig{Password: "short"},
			},
			wantErr: true,
		},
		{
			name: "development weak storage secrets accepted",
			cfg: Config{
				Server: ServerConfig{Environment: "development"},
				JWT:    JWTConfig{Secret: strongSecret},
				MinIO:  MinIOConfig{SecretKey: "Admin123456!"},
				Neo4j:  Neo4jConfig{Password: "Admin123456!"},
			},
		},
		{
			name: "production strong config accepted",
			cfg: Config{
				Server: ServerConfig{
					Environment:        "production",
					CORSAllowedOrigins: []string{"https://app.example.com"},
				},
				JWT:    JWTConfig{Secret: strongSecret},
				Collab: CollabConfig{JWTSecret: strings.Repeat("h", 32)},
				MinIO:  MinIOConfig{SecretKey: strongStorageSecret},
				Neo4j:  Neo4jConfig{Password: strongStorageSecret},
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := tt.cfg.ValidateSecurity()
			if tt.wantErr {
				if err == nil {
					t.Fatal("ValidateSecurity() error = nil, want error")
				}
				return
			}
			if err != nil {
				t.Fatalf("ValidateSecurity() error = %v", err)
			}
			if tt.wantGenerated && len(tt.cfg.JWT.Secret) != 64 {
				t.Fatalf("generated JWT secret length = %d, want 64", len(tt.cfg.JWT.Secret))
			}
		})
	}
}

func setSecurityLoadEnv(t *testing.T) {
	t.Helper()
	t.Setenv("ENVIRONMENT", "development")
	t.Setenv("JWT_SECRET", "config-test-jwt-secret-32-bytes-minimum")
	t.Setenv("HOCUSPOCUS_JWT_SECRET", "")
	t.Setenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000")
}

func restoreEnv(t *testing.T, key string) {
	t.Helper()
	old, ok := os.LookupEnv(key)
	t.Cleanup(func() {
		if ok {
			os.Setenv(key, old)
			return
		}
		os.Unsetenv(key)
	})
}
