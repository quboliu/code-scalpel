// Package version provides version information for the application.
package version

var (
	// Version is the current version of Code Scalpel
	Version = "0.1.0"

	// GitCommit is the git commit hash (set at build time)
	GitCommit = "unknown"

	// BuildDate is the build date (set at build time)
	BuildDate = "unknown"
)

// Info returns a formatted version string
func Info() string {
	return Version + " (commit: " + GitCommit + ", built: " + BuildDate + ")"
}
