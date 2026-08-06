package bootstrap

import (
	"testing"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
)

func TestMigrateArtifactReadmeToProfileIsIdempotent(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.Exec(`CREATE TABLE artifact_runs (id text primary key, track text not null)`).Error; err != nil {
		t.Fatalf("create artifact_runs: %v", err)
	}
	if err := db.Exec(`CREATE TABLE jobs (id text primary key, job_type text not null)`).Error; err != nil {
		t.Fatalf("create jobs: %v", err)
	}
	if err := db.Exec(`INSERT INTO artifact_runs (id, track) VALUES ('run-readme', 'readme'), ('run-profile', 'profile')`).Error; err != nil {
		t.Fatalf("seed artifact_runs: %v", err)
	}
	if err := db.Exec(`INSERT INTO jobs (id, job_type) VALUES ('job-readme', 'artifact.readme'), ('job-profile', 'artifact.profile')`).Error; err != nil {
		t.Fatalf("seed jobs: %v", err)
	}

	for i := 0; i < 2; i++ {
		if err := MigrateArtifactReadmeToProfile(db); err != nil {
			t.Fatalf("migration run %d: %v", i+1, err)
		}
	}

	var readmeRuns int64
	if err := db.Table("artifact_runs").Where("track = ?", "readme").Count(&readmeRuns).Error; err != nil {
		t.Fatalf("count readme runs: %v", err)
	}
	if readmeRuns != 0 {
		t.Fatalf("readme runs = %d, want 0", readmeRuns)
	}
	var profileRuns int64
	if err := db.Table("artifact_runs").Where("track = ?", "profile").Count(&profileRuns).Error; err != nil {
		t.Fatalf("count profile runs: %v", err)
	}
	if profileRuns != 2 {
		t.Fatalf("profile runs = %d, want 2", profileRuns)
	}

	var readmeJobs int64
	if err := db.Table("jobs").Where("job_type = ?", "artifact.readme").Count(&readmeJobs).Error; err != nil {
		t.Fatalf("count readme jobs: %v", err)
	}
	if readmeJobs != 0 {
		t.Fatalf("readme jobs = %d, want 0", readmeJobs)
	}
	var profileJobs int64
	if err := db.Table("jobs").Where("job_type = ?", "artifact.profile").Count(&profileJobs).Error; err != nil {
		t.Fatalf("count profile jobs: %v", err)
	}
	if profileJobs != 2 {
		t.Fatalf("profile jobs = %d, want 2", profileJobs)
	}
}
