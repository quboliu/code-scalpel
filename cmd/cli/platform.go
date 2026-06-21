package main

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"text/tabwriter"
	"time"

	authapi "github.com/quboliu/code-scalpel/backend/pkg/api/auth"
	filesapi "github.com/quboliu/code-scalpel/backend/pkg/api/files"
	graphapi "github.com/quboliu/code-scalpel/backend/pkg/api/graph"
	jobapi "github.com/quboliu/code-scalpel/backend/pkg/api/job"
	projectapi "github.com/quboliu/code-scalpel/backend/pkg/api/project"
	uploadapi "github.com/quboliu/code-scalpel/backend/pkg/api/upload"
)

const defaultAPIBaseURL = "http://localhost:8080/api/v1"

type cliConfig struct {
	BaseURL string `json:"base_url"`
	Token   string `json:"token,omitempty"`
}

type apiError struct {
	StatusCode int
	Message    string
	ErrorCode  string
	Details    string
}

func (e *apiError) Error() string {
	if e.Details != "" {
		return fmt.Sprintf("api error (%d): %s: %s", e.StatusCode, e.Message, e.Details)
	}
	return fmt.Sprintf("api error (%d): %s", e.StatusCode, e.Message)
}

type apiClient struct {
	baseURL    string
	token      string
	httpClient *http.Client
}

func newAPIClient(cfg cliConfig) *apiClient {
	baseURL := strings.TrimRight(strings.TrimSpace(cfg.BaseURL), "/")
	if baseURL == "" {
		baseURL = defaultAPIBaseURL
	}
	return &apiClient{
		baseURL: baseURL,
		token:   strings.TrimSpace(cfg.Token),
		httpClient: &http.Client{
			Timeout: 60 * time.Second,
		},
	}
}

func (c *apiClient) doJSON(method, path string, query url.Values, body any, authRequired bool, out any) error {
	var payload io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal request: %w", err)
		}
		payload = bytes.NewReader(data)
	}

	endpoint := c.baseURL + path
	if len(query) > 0 {
		endpoint += "?" + query.Encode()
	}

	req, err := http.NewRequest(method, endpoint, payload)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if authRequired {
		if c.token == "" {
			return errors.New("not logged in; run `code-scalpel auth login` first")
		}
		req.Header.Set("Authorization", "Bearer "+c.token)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		var apiResp struct {
			Error     string `json:"error"`
			ErrorCode string `json:"error_code"`
			Message   string `json:"message"`
			Details   string `json:"details"`
		}
		_ = json.NewDecoder(resp.Body).Decode(&apiResp)
		if apiResp.Error == "" {
			apiResp.Error = resp.Status
		}
		details := apiResp.Details
		if details == "" {
			details = apiResp.Message
		}
		return &apiError{
			StatusCode: resp.StatusCode,
			Message:    apiResp.Error,
			ErrorCode:  apiResp.ErrorCode,
			Details:    details,
		}
	}

	if out == nil || resp.StatusCode == http.StatusNoContent {
		_, err := io.Copy(io.Discard, resp.Body)
		return err
	}

	return json.NewDecoder(resp.Body).Decode(out)
}

func uploadFileToPresignedURL(uploadURL, filePath string) error {
	f, err := os.Open(filePath)
	if err != nil {
		return err
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil {
		return err
	}

	req, err := http.NewRequest(http.MethodPut, uploadURL, f)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/zip")
	req.ContentLength = info.Size()

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		return fmt.Errorf("upload failed with status %s: %s", resp.Status, strings.TrimSpace(string(body)))
	}

	return nil
}

func parseFlagSetWithLeadingArgs(fs *flag.FlagSet, args []string, leadingArgs int) ([]string, error) {
	if leadingArgs <= 0 || len(args) == 0 || strings.HasPrefix(args[0], "-") {
		return nil, fs.Parse(args)
	}

	if len(args) < leadingArgs {
		return nil, fs.Parse(args)
	}

	positional := append([]string(nil), args[:leadingArgs]...)
	rest := args[leadingArgs:]
	if err := fs.Parse(rest); err != nil {
		return nil, err
	}
	return positional, nil
}

func runConfigCommand(args []string) error {
	if len(args) == 0 {
		printConfigUsage()
		return nil
	}

	switch args[0] {
	case "show":
		cfg, err := loadCLIConfig()
		if err != nil {
			return err
		}
		fmt.Printf("Config path: %s\n", mustConfigPath())
		fmt.Printf("Base URL:    %s\n", cfg.BaseURL)
		if cfg.Token == "" {
			fmt.Println("Token:       <empty>")
		} else {
			fmt.Println("Token:       <stored>")
		}
		return nil
	case "path":
		fmt.Println(mustConfigPath())
		return nil
	case "set-base-url":
		fs := flag.NewFlagSet("config set-base-url", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		value := fs.String("value", "", "API base URL, for example http://localhost:8080/api/v1")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		if strings.TrimSpace(*value) == "" {
			return errors.New("--value is required")
		}
		cfg, err := loadCLIConfig()
		if err != nil {
			return err
		}
		cfg.BaseURL = normalizeBaseURL(*value)
		if err := saveCLIConfig(cfg); err != nil {
			return err
		}
		fmt.Printf("Updated base URL to %s\n", cfg.BaseURL)
		return nil
	default:
		printConfigUsage()
		return fmt.Errorf("unknown config subcommand %q", args[0])
	}
}

func runAuthCommand(args []string) error {
	if len(args) == 0 {
		printAuthUsage()
		return nil
	}

	switch args[0] {
	case "login":
		fs := flag.NewFlagSet("auth login", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		email := fs.String("email", "", "User email")
		password := fs.String("password", "", "User password")
		baseURL := fs.String("base-url", "", "Override API base URL")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		if *email == "" || *password == "" {
			return errors.New("--email and --password are required")
		}

		cfg, err := loadCLIConfig()
		if err != nil {
			return err
		}
		if *baseURL != "" {
			cfg.BaseURL = normalizeBaseURL(*baseURL)
		}
		client := newAPIClient(cfg)

		var resp authapi.AuthResponse
		if err := client.doJSON(http.MethodPost, "/auth/login", nil, authapi.LoginRequest{
			Email:    *email,
			Password: *password,
		}, false, &resp); err != nil {
			return err
		}

		cfg.Token = resp.Token
		cfg.BaseURL = client.baseURL
		if err := saveCLIConfig(cfg); err != nil {
			return err
		}

		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("Logged in as %s (%s)\n", resp.User.DisplayName, resp.User.Email)
		fmt.Printf("API base URL: %s\n", cfg.BaseURL)
		return nil

	case "register":
		fs := flag.NewFlagSet("auth register", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		email := fs.String("email", "", "User email")
		password := fs.String("password", "", "User password")
		displayName := fs.String("display-name", "", "Display name")
		baseURL := fs.String("base-url", "", "Override API base URL")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		if *email == "" || *password == "" || *displayName == "" {
			return errors.New("--email, --password and --display-name are required")
		}

		cfg, err := loadCLIConfig()
		if err != nil {
			return err
		}
		if *baseURL != "" {
			cfg.BaseURL = normalizeBaseURL(*baseURL)
		}
		client := newAPIClient(cfg)

		var resp authapi.AuthResponse
		if err := client.doJSON(http.MethodPost, "/auth/register", nil, authapi.RegisterRequest{
			Email:       *email,
			Password:    *password,
			DisplayName: *displayName,
		}, false, &resp); err != nil {
			return err
		}

		cfg.Token = resp.Token
		cfg.BaseURL = client.baseURL
		if err := saveCLIConfig(cfg); err != nil {
			return err
		}

		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("Registered and logged in as %s (%s)\n", resp.User.DisplayName, resp.User.Email)
		return nil

	case "me":
		fs := flag.NewFlagSet("auth me", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		jsonOut := fs.Bool("json", false, "Print JSON response")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp authapi.UserInfo
		if err := client.doJSON(http.MethodGet, "/auth/me", nil, nil, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("ID:           %s\n", resp.ID)
		fmt.Printf("Email:        %s\n", resp.Email)
		fmt.Printf("Display name: %s\n", resp.DisplayName)
		return nil

	case "logout":
		cfg, err := loadCLIConfig()
		if err != nil {
			return err
		}
		cfg.Token = ""
		if err := saveCLIConfig(cfg); err != nil {
			return err
		}
		fmt.Println("Logged out")
		return nil
	default:
		printAuthUsage()
		return fmt.Errorf("unknown auth subcommand %q", args[0])
	}
}

func runProjectsCommand(args []string) error {
	if len(args) == 0 {
		printProjectsUsage()
		return nil
	}

	switch args[0] {
	case "list":
		fs := flag.NewFlagSet("projects list", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		page := fs.Int("page", 1, "Page number")
		pageSize := fs.Int("page-size", 20, "Page size")
		includePublic := fs.Bool("include-public", false, "Include public projects")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}

		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}

		query := url.Values{}
		query.Set("page", strconv.Itoa(*page))
		query.Set("page_size", strconv.Itoa(*pageSize))
		if *includePublic {
			query.Set("include_public", "true")
		}

		var resp projectapi.ProjectListResponse
		if err := client.doJSON(http.MethodGet, "/projects", query, nil, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		printProjectsTable(resp.Projects)
		fmt.Printf("\nTotal: %d  Page: %d  Page size: %d\n", resp.Total, resp.Page, resp.PageSize)
		return nil

	case "get":
		fs := flag.NewFlagSet("projects get", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel projects get <project-id>")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp projectapi.ProjectResponse
		projectID := firstArg(positional, fs)
		if err := client.doJSON(http.MethodGet, "/projects/"+projectID, nil, nil, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		printProjectDetails(resp)
		return nil

	case "create":
		fs := flag.NewFlagSet("projects create", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		name := fs.String("name", "", "Project name")
		description := fs.String("description", "", "Project description")
		visibility := fs.String("visibility", "private", "Visibility: public or private")
		sourceType := fs.String("source-type", "zip_upload", "Source type: zip_upload or git_url")
		sourceURL := fs.String("source-url", "", "Git source URL when source-type=git_url")
		language := fs.String("language", "", "Primary language: go, java, python, c, cpp, rust, typescript")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		if err := fs.Parse(args[1:]); err != nil {
			return err
		}
		if *name == "" {
			return errors.New("--name is required")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp projectapi.ProjectResponse
		if err := client.doJSON(http.MethodPost, "/projects", nil, projectapi.CreateProjectRequest{
			Name:        *name,
			Description: *description,
			Visibility:  *visibility,
			SourceType:  *sourceType,
			SourceURL:   *sourceURL,
			Language:    *language,
		}, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("Created project %s (%s)\n", resp.Name, resp.ID)
		return nil

	case "update":
		fs := flag.NewFlagSet("projects update", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		name := fs.String("name", "", "Updated project name")
		description := fs.String("description", "", "Updated project description")
		visibility := fs.String("visibility", "", "Updated visibility: public or private")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel projects update <project-id> [flags]")
		}
		if *name == "" && *description == "" && *visibility == "" {
			return errors.New("set at least one of --name, --description or --visibility")
		}
		req := projectapi.UpdateProjectRequest{}
		if *name != "" {
			req.Name = name
		}
		if *description != "" {
			req.Description = description
		}
		if *visibility != "" {
			req.Visibility = visibility
		}

		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp projectapi.ProjectResponse
		projectID := firstArg(positional, fs)
		if err := client.doJSON(http.MethodPut, "/projects/"+projectID, nil, req, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("Updated project %s (%s)\n", resp.Name, resp.ID)
		return nil

	case "delete":
		fs := flag.NewFlagSet("projects delete", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		yes := fs.Bool("yes", false, "Skip confirmation prompt")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel projects delete <project-id> [--yes]")
		}
		projectID := firstArg(positional, fs)
		if !*yes {
			fmt.Printf("Delete project %s? Type 'yes' to continue: ", projectID)
			var confirm string
			if _, err := fmt.Scanln(&confirm); err != nil {
				return err
			}
			if confirm != "yes" {
				return errors.New("aborted")
			}
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		if err := client.doJSON(http.MethodDelete, "/projects/"+projectID, nil, nil, true, nil); err != nil {
			return err
		}
		fmt.Printf("Deleted project %s\n", projectID)
		return nil

	case "upload":
		fs := flag.NewFlagSet("projects upload", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		filePath := fs.String("file", "", "Path to source ZIP file")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 || *filePath == "" {
			return errors.New("usage: code-scalpel projects upload <project-id> --file ./source.zip")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		projectID := firstArg(positional, fs)

		var uploadResp uploadapi.UploadURLResponse
		if err := client.doJSON(http.MethodPost, "/projects/"+projectID+"/upload-url", nil, map[string]any{}, true, &uploadResp); err != nil {
			return err
		}
		if err := uploadFileToPresignedURL(uploadResp.UploadURL, *filePath); err != nil {
			return err
		}
		var confirmResp uploadapi.UploadCompleteResponse
		if err := client.doJSON(http.MethodPost, "/projects/"+projectID+"/upload-complete", nil, uploadapi.UploadCompleteRequest{
			ObjectKey: uploadResp.ObjectKey,
		}, true, &confirmResp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(confirmResp)
		}
		fmt.Printf("Uploaded %s to project %s\n", filepath.Base(*filePath), projectID)
		return nil

	case "analyze":
		fs := flag.NewFlagSet("projects analyze", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		language := fs.String("language", "", "Analysis language")
		force := fs.Bool("force", false, "Force a new analysis run even when the uploaded source archive is unchanged")
		wait := fs.Bool("wait", false, "Wait until the job reaches a terminal state")
		pollInterval := fs.Duration("poll-interval", 5*time.Second, "Polling interval when --wait is enabled")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 || *language == "" {
			return errors.New("usage: code-scalpel projects analyze <project-id> --language go [--force] [--wait]")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		projectID := firstArg(positional, fs)

		var resp jobapi.JobResponse
		if err := client.doJSON(http.MethodPost, "/projects/"+projectID+"/analyze", nil, jobapi.CreateJobRequest{
			Language: *language,
			Force:    *force,
		}, true, &resp); err != nil {
			var apiErr *apiError
			if errors.As(err, &apiErr) && apiErr.StatusCode == http.StatusConflict && apiErr.ErrorCode == "source_unchanged" && !*force {
				return fmt.Errorf("source archive unchanged for project %s; rerun with --force to create a new analysis job", projectID)
			}
			return err
		}
		if *wait {
			resp, err = waitForJob(client, resp.ID, *pollInterval)
			if err != nil {
				return err
			}
		}
		if *jsonOut {
			return printJSON(resp)
		}
		printJobDetails(resp)
		return nil

	case "jobs":
		fs := flag.NewFlagSet("projects jobs", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel projects jobs <project-id>")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp jobapi.JobListResponse
		projectID := firstArg(positional, fs)
		if err := client.doJSON(http.MethodGet, "/projects/"+projectID+"/jobs", nil, nil, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		printJobsTable(resp.Jobs)
		return nil

	case "graph":
		fs := flag.NewFlagSet("projects graph", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		maxNodes := fs.Int("max-nodes", 500, "Maximum nodes to request")
		output := fs.String("output", "", "Write graph JSON to file")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel projects graph <project-id> [--max-nodes 500]")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		query := url.Values{}
		query.Set("max_nodes", strconv.Itoa(*maxNodes))
		projectID := firstArg(positional, fs)
		var resp graphapi.GraphResponse
		if err := client.doJSON(http.MethodGet, "/projects/"+projectID+"/graph", query, nil, true, &resp); err != nil {
			return err
		}
		if *output != "" {
			if err := writeJSONFile(*output, resp); err != nil {
				return err
			}
			fmt.Printf("Wrote graph JSON to %s\n", *output)
			return nil
		}
		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("Nodes: %d\nEdges: %d\n", resp.TotalNodes, resp.TotalEdges)
		return nil

	case "files":
		return runProjectFilesCommand(args[1:])

	default:
		printProjectsUsage()
		return fmt.Errorf("unknown projects subcommand %q", args[0])
	}
}

func runProjectFilesCommand(args []string) error {
	if len(args) == 0 {
		printProjectFilesUsage()
		return nil
	}

	switch args[0] {
	case "tree":
		fs := flag.NewFlagSet("projects files tree", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		output := fs.String("output", "", "Write JSON output to file")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel projects files tree <project-id>")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp filesapi.FileTreeResponse
		projectID := firstArg(positional, fs)
		if err := client.doJSON(http.MethodGet, "/projects/"+projectID+"/files/tree", nil, nil, true, &resp); err != nil {
			return err
		}
		if *output != "" {
			if err := writeJSONFile(*output, resp); err != nil {
				return err
			}
			fmt.Printf("Wrote file tree JSON to %s\n", *output)
			return nil
		}
		if *jsonOut {
			return printJSON(resp)
		}
		fmt.Printf("Files: %d  Directories: %d\n", resp.TotalFiles, resp.TotalDirs)
		printFileTree(resp.Root, "")
		return nil

	case "content":
		fs := flag.NewFlagSet("projects files content", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		targetPath := fs.String("path", "", "Path inside the uploaded ZIP")
		output := fs.String("output", "", "Write file content to a local file")
		decodeBase64 := fs.Bool("decode-base64", true, "Decode base64 payloads before writing output")
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 || *targetPath == "" {
			return errors.New("usage: code-scalpel projects files content <project-id> --path relative/file.go")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		query := url.Values{}
		query.Set("path", *targetPath)
		projectID := firstArg(positional, fs)
		var resp filesapi.FileContentResponse
		if err := client.doJSON(http.MethodGet, "/projects/"+projectID+"/files/content", query, nil, true, &resp); err != nil {
			return err
		}
		if *output != "" {
			if err := writeFileContent(*output, resp, *decodeBase64); err != nil {
				return err
			}
			fmt.Printf("Wrote file content to %s\n", *output)
			return nil
		}
		if *jsonOut {
			return printJSON(resp)
		}
		printFileContent(resp)
		return nil

	default:
		printProjectFilesUsage()
		return fmt.Errorf("unknown projects files subcommand %q", args[0])
	}
}

func runJobsCommand(args []string) error {
	if len(args) == 0 {
		printJobsUsage()
		return nil
	}

	switch args[0] {
	case "get":
		fs := flag.NewFlagSet("jobs get", flag.ContinueOnError)
		fs.SetOutput(os.Stderr)
		jsonOut := fs.Bool("json", false, "Print JSON response")
		positional, err := parseFlagSetWithLeadingArgs(fs, args[1:], 1)
		if err != nil {
			return err
		}
		if len(positional)+fs.NArg() != 1 {
			return errors.New("usage: code-scalpel jobs get <job-id>")
		}
		client, err := loadConfiguredClient()
		if err != nil {
			return err
		}
		var resp jobapi.JobResponse
		jobID := firstArg(positional, fs)
		if err := client.doJSON(http.MethodGet, "/jobs/"+jobID, nil, nil, true, &resp); err != nil {
			return err
		}
		if *jsonOut {
			return printJSON(resp)
		}
		printJobDetails(resp)
		return nil
	default:
		printJobsUsage()
		return fmt.Errorf("unknown jobs subcommand %q", args[0])
	}
}

func waitForJob(client *apiClient, jobID string, interval time.Duration) (jobapi.JobResponse, error) {
	for {
		var resp jobapi.JobResponse
		if err := client.doJSON(http.MethodGet, "/jobs/"+jobID, nil, nil, true, &resp); err != nil {
			return jobapi.JobResponse{}, err
		}
		fmt.Fprintf(os.Stderr, "Job %s: %s (%d%%)\n", resp.ID, resp.Status, resp.Progress)
		switch resp.Status {
		case "success", "failed", "timeout":
			return resp, nil
		}
		time.Sleep(interval)
	}
}

func loadConfiguredClient() (*apiClient, error) {
	cfg, err := loadCLIConfig()
	if err != nil {
		return nil, err
	}
	return newAPIClient(cfg), nil
}

func loadCLIConfig() (cliConfig, error) {
	cfg := cliConfig{BaseURL: defaultAPIBaseURL}
	path, err := cliConfigPath()
	if err != nil {
		return cfg, err
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return cfg, nil
		}
		return cfg, err
	}
	if err := json.Unmarshal(data, &cfg); err != nil {
		return cliConfig{}, fmt.Errorf("parse config %s: %w", path, err)
	}
	cfg.BaseURL = normalizeBaseURL(cfg.BaseURL)
	return cfg, nil
}

func saveCLIConfig(cfg cliConfig) error {
	path, err := cliConfigPath()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	cfg.BaseURL = normalizeBaseURL(cfg.BaseURL)
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o600)
}

func cliConfigPath() (string, error) {
	dir, err := os.UserConfigDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(dir, "code-scalpel", "config.json"), nil
}

func mustConfigPath() string {
	path, err := cliConfigPath()
	if err != nil {
		return "<unknown>"
	}
	return path
}

func normalizeBaseURL(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return defaultAPIBaseURL
	}
	return strings.TrimRight(value, "/")
}

func printJSON(v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	fmt.Println(string(data))
	return nil
}

func writeJSONFile(path string, v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

func printProjectsTable(projects []projectapi.ProjectResponse) {
	w := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)
	fmt.Fprintln(w, "ID\tNAME\tLANGUAGE\tVISIBILITY\tSOURCE\tUPDATED")
	for i := range projects {
		p := &projects[i]
		fmt.Fprintf(w, "%s\t%s\t%s\t%s\t%s\t%s\n", p.ID, p.Name, emptyDash(p.Language), p.Visibility, p.SourceType, p.UpdatedAt)
	}
	w.Flush()
}

func printJobsTable(jobs []jobapi.JobResponse) {
	w := tabwriter.NewWriter(os.Stdout, 0, 4, 2, ' ', 0)
	fmt.Fprintln(w, "ID\tLANGUAGE\tSTATUS\tPROGRESS\tATTEMPTS\tCREATED")
	for i := range jobs {
		j := &jobs[i]
		fmt.Fprintf(w, "%s\t%s\t%s\t%d%%\t%d\t%s\n", j.ID, j.Language, j.Status, j.Progress, j.Attempts, j.CreatedAt)
	}
	w.Flush()
}

func printProjectDetails(p projectapi.ProjectResponse) {
	fmt.Printf("ID:          %s\n", p.ID)
	fmt.Printf("Name:        %s\n", p.Name)
	fmt.Printf("Description: %s\n", p.Description)
	fmt.Printf("Visibility:  %s\n", p.Visibility)
	fmt.Printf("Source type: %s\n", p.SourceType)
	fmt.Printf("Source URL:  %s\n", emptyDash(p.SourceURL))
	fmt.Printf("Language:    %s\n", emptyDash(p.Language))
	fmt.Printf("Created at:  %s\n", p.CreatedAt)
	fmt.Printf("Updated at:  %s\n", p.UpdatedAt)
}

func printJobDetails(j jobapi.JobResponse) {
	fmt.Printf("ID:               %s\n", j.ID)
	fmt.Printf("Project ID:       %s\n", j.ProjectID)
	fmt.Printf("Status:           %s\n", j.Status)
	fmt.Printf("Language:         %s\n", j.Language)
	fmt.Printf("Progress:         %d%%\n", j.Progress)
	fmt.Printf("Attempts:         %d\n", j.Attempts)
	fmt.Printf("Analyzer version: %s\n", emptyDash(j.AnalyzerVersion))
	fmt.Printf("Commit hash:      %s\n", emptyDash(j.CommitHash))
	fmt.Printf("Started at:       %s\n", derefString(j.StartedAt))
	fmt.Printf("Completed at:     %s\n", derefString(j.CompletedAt))
	fmt.Printf("Created at:       %s\n", j.CreatedAt)
	if j.ErrorMessage != "" {
		fmt.Printf("Error:            %s\n", j.ErrorMessage)
	}
}

func printFileTree(node filesapi.FileNode, prefix string) {
	name := node.Name
	if name == "" {
		name = "."
	}
	fmt.Printf("%s%s\n", prefix, name)
	for _, child := range node.Children {
		printFileTree(child, prefix+"  ")
	}
}

func printFileContent(resp filesapi.FileContentResponse) {
	fmt.Printf("Path:      %s\n", resp.Path)
	fmt.Printf("Encoding:  %s\n", resp.Encoding)
	fmt.Printf("Size:      %d\n", resp.Size)
	fmt.Printf("Binary:    %t\n", resp.IsBinary)
	fmt.Printf("Truncated: %t\n", resp.Truncated)
	fmt.Println()

	if resp.Encoding == "utf-8" {
		fmt.Print(resp.Content)
		if !strings.HasSuffix(resp.Content, "\n") {
			fmt.Println()
		}
		return
	}

	fmt.Println(resp.Content)
}

func writeFileContent(path string, resp filesapi.FileContentResponse, decodeBase64 bool) error {
	var data []byte
	var err error
	switch {
	case resp.Encoding == "utf-8":
		data = []byte(resp.Content)
	case resp.Encoding == "base64" && decodeBase64:
		data, err = base64.StdEncoding.DecodeString(resp.Content)
		if err != nil {
			return err
		}
	default:
		data = []byte(resp.Content)
	}
	return os.WriteFile(path, data, 0o644)
}

func firstArg(positional []string, fs *flag.FlagSet) string {
	if len(positional) > 0 {
		return positional[0]
	}
	return fs.Arg(0)
}

func emptyDash(v string) string {
	if strings.TrimSpace(v) == "" {
		return "-"
	}
	return v
}

func derefString(v *string) string {
	if v == nil || strings.TrimSpace(*v) == "" {
		return "-"
	}
	return *v
}

func printAuthUsage() {
	fmt.Println(`Usage:
  code-scalpel auth login --email <email> --password <password> [--base-url ...]
  code-scalpel auth register --email <email> --password <password> --display-name <name>
  code-scalpel auth me
  code-scalpel auth logout`)
}

func printConfigUsage() {
	fmt.Println(`Usage:
  code-scalpel config show
  code-scalpel config path
  code-scalpel config set-base-url --value http://localhost:8080/api/v1`)
}

func printProjectsUsage() {
	fmt.Println(`Usage:
  code-scalpel projects list [--include-public] [--page 1] [--page-size 20]
  code-scalpel projects get <project-id>
  code-scalpel projects create --name <name> [--description ...] [--visibility private] [--source-type zip_upload] [--language go]
  code-scalpel projects update <project-id> [--name ...] [--description ...] [--visibility ...]
  code-scalpel projects delete <project-id> [--yes]
  code-scalpel projects upload <project-id> --file ./source.zip
  code-scalpel projects analyze <project-id> --language go [--force] [--wait]
  code-scalpel projects jobs <project-id>
  code-scalpel projects graph <project-id> [--max-nodes 500] [--json]
  code-scalpel projects files <tree|content> ...`)
}

func printProjectFilesUsage() {
	fmt.Println(`Usage:
  code-scalpel projects files tree <project-id> [--json]
  code-scalpel projects files content <project-id> --path relative/file.go [--output ./local.file]`)
}

func printJobsUsage() {
	fmt.Println(`Usage:
  code-scalpel jobs get <job-id> [--json]`)
}
