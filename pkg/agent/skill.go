package agent

import (
	"bufio"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

// SkillDefinition is a self-contained, freeform agent capability.
// Unlike a Workflow (fixed-step pipeline), a Skill has its own system prompt
// and autonomously decides which tools to call and in what order.
//
// Each skill is defined as a directory containing SKILL.md with YAML frontmatter:
//
//	skills/
//	├── architecture_analyst/
//	│   └── SKILL.md
//	├── code_explorer/
//	│   └── SKILL.md
//
// SKILL.md format:
//
//	---
//	name: architecture_analyst
//	description: 资深架构师，自主评估项目整体架构健康度
//	allowed_tools: [list_packages, detect_circular_deps, ...]
//	category: analysis
//	icon: Building2
//	color: blue
//	---
//	# System prompt content (markdown)
//	...
type SkillDefinition struct {
	Slug         string   `json:"slug"`          // Directory name
	Name         string   `json:"name"`          // From frontmatter
	Description  string   `json:"description"`   // Short description for discovery
	AllowedTools []string `json:"allowed_tools"`  // Tool whitelist (empty = all)
	Category     string   `json:"category"`       // analysis, exploration, generation
	Icon         string   `json:"icon"`           // Lucide icon name
	Color        string   `json:"color"`          // Tailwind color key
	Prompt       string   `json:"prompt"`          // Markdown body (the system prompt)
}

// skillFrontmatter is the YAML frontmatter parsed from SKILL.md.
type skillFrontmatter struct {
	Name         string   `yaml:"name"`
	Description  string   `yaml:"description"`
	AllowedTools []string `yaml:"allowed_tools"`
	Category     string   `yaml:"category"`
	Icon         string   `yaml:"icon"`
	Color        string   `yaml:"color"`
}

// SkillRegistry holds all loaded skill definitions.
type SkillRegistry struct {
	skills map[string]*SkillDefinition
	order  []string
}

// NewSkillRegistry creates an empty skill registry.
func NewSkillRegistry() *SkillRegistry {
	return &SkillRegistry{
		skills: make(map[string]*SkillDefinition),
	}
}

// Register adds a skill definition to the registry.
func (r *SkillRegistry) Register(skill *SkillDefinition) {
	if _, exists := r.skills[skill.Slug]; !exists {
		r.order = append(r.order, skill.Slug)
	}
	r.skills[skill.Slug] = skill
}

// Get returns a skill by slug.
func (r *SkillRegistry) Get(slug string) (*SkillDefinition, bool) {
	s, ok := r.skills[slug]
	return s, ok
}

// List returns all skills in registration order.
func (r *SkillRegistry) List() []*SkillDefinition {
	result := make([]*SkillDefinition, 0, len(r.order))
	for _, slug := range r.order {
		if s, ok := r.skills[slug]; ok {
			result = append(result, s)
		}
	}
	return result
}

// Len returns the number of registered skills.
func (r *SkillRegistry) Len() int {
	return len(r.skills)
}

// LoadSkillsFromDir scans a directory for skill subdirectories.
// Each subdirectory must contain a SKILL.md file with YAML frontmatter.
func LoadSkillsFromDir(dir string) ([]*SkillDefinition, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("read skills dir: %w", err)
	}

	var skills []*SkillDefinition
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		skillFile := filepath.Join(dir, entry.Name(), "SKILL.md")
		skill, err := parseSkillFile(skillFile, entry.Name())
		if err != nil {
			slog.Warn("skip invalid skill", "dir", entry.Name(), "error", err)
			continue
		}
		skills = append(skills, skill)
	}
	return skills, nil
}

// parseSkillFile reads and parses a SKILL.md file.
func parseSkillFile(path, slug string) (*SkillDefinition, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", path, err)
	}

	frontmatter, body, err := splitFrontmatter(string(data))
	if err != nil {
		return nil, fmt.Errorf("parse frontmatter in %s: %w", path, err)
	}

	var fm skillFrontmatter
	if err := yaml.Unmarshal([]byte(frontmatter), &fm); err != nil {
		return nil, fmt.Errorf("parse YAML in %s: %w", path, err)
	}

	if fm.Name == "" {
		fm.Name = slug
	}
	if fm.Category == "" {
		fm.Category = "analysis"
	}

	return &SkillDefinition{
		Slug:         slug,
		Name:         fm.Name,
		Description:  fm.Description,
		AllowedTools: fm.AllowedTools,
		Category:     fm.Category,
		Icon:         fm.Icon,
		Color:        fm.Color,
		Prompt:       strings.TrimSpace(body),
	}, nil
}

// splitFrontmatter splits a document with YAML frontmatter (--- delimited) into
// the frontmatter string and the remaining body.
func splitFrontmatter(content string) (string, string, error) {
	scanner := bufio.NewScanner(strings.NewReader(content))

	// Expect first line to be ---
	if !scanner.Scan() || strings.TrimSpace(scanner.Text()) != "---" {
		// No frontmatter: entire content is body
		return "", content, nil
	}

	var fmLines []string
	for scanner.Scan() {
		line := scanner.Text()
		if strings.TrimSpace(line) == "---" {
			// End of frontmatter
			rest := content[strings.Index(content, line)+len(line)+1:]
			return strings.Join(fmLines, "\n"), rest, nil
		}
		fmLines = append(fmLines, line)
	}

	return "", "", fmt.Errorf("unterminated frontmatter (missing closing ---)")
}

// --- Legacy compatibility ---

// Skill is the legacy YAML-based skill structure (used by old SkillLoader).
// Kept for backward compatibility with existing YAML skill files.
type Skill struct {
	Slug            string         `yaml:"slug" json:"slug"`
	Name            string         `yaml:"name" json:"name"`
	Description     string         `yaml:"description" json:"description"`
	Version         string         `yaml:"version" json:"version"`
	Tags            []string       `yaml:"tags,omitempty" json:"tags,omitempty"`
	Author          string         `yaml:"author,omitempty" json:"author,omitempty"`
	Steps           []StrategyStep `yaml:"steps" json:"steps"`
	AllowedTools    []string       `yaml:"allowed_tools,omitempty" json:"allowed_tools,omitempty"`
	SynthesisPrompt string         `yaml:"synthesis_prompt" json:"synthesis_prompt"`
	MaxSteps        int            `yaml:"max_steps,omitempty" json:"max_steps,omitempty"`
}

// ToStrategy converts a legacy Skill to a Strategy for execution by the engine.
func (s *Skill) ToStrategy() *Strategy {
	return &Strategy{
		Name:            s.Slug,
		Description:     s.Description,
		Steps:           s.Steps,
		SynthesisPrompt: s.SynthesisPrompt,
	}
}

// SkillLoader discovers and loads legacy YAML skills from directories.
type SkillLoader struct {
	dirs []string
}

func NewSkillLoader(dirs ...string) *SkillLoader {
	return &SkillLoader{dirs: dirs}
}

func (l *SkillLoader) LoadAll() ([]*Skill, error) {
	var skills []*Skill
	for _, dir := range l.dirs {
		dirSkills, err := l.loadDir(dir)
		if err != nil {
			continue
		}
		skills = append(skills, dirSkills...)
	}
	return skills, nil
}

func (l *SkillLoader) loadDir(dir string) ([]*Skill, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var skills []*Skill
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		name := entry.Name()
		if !strings.HasSuffix(name, ".yaml") && !strings.HasSuffix(name, ".yml") {
			continue
		}
		skill, err := l.loadFile(filepath.Join(dir, name))
		if err != nil {
			continue
		}
		skills = append(skills, skill)
	}
	return skills, nil
}

func (l *SkillLoader) loadFile(path string) (*Skill, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var skill Skill
	if err := yaml.Unmarshal(data, &skill); err != nil {
		return nil, fmt.Errorf("parse skill %s: %w", path, err)
	}
	if skill.Slug == "" {
		return nil, fmt.Errorf("skill %s: missing slug", path)
	}
	return &skill, nil
}

func SearchSkills(skills []*Skill, query string) []*Skill {
	if query == "" {
		return skills
	}
	query = strings.ToLower(query)
	var matches []*Skill
	for _, s := range skills {
		if strings.Contains(strings.ToLower(s.Name), query) ||
			strings.Contains(strings.ToLower(s.Description), query) ||
			strings.Contains(strings.ToLower(s.Slug), query) ||
			containsAny(s.Tags, query) {
			matches = append(matches, s)
		}
	}
	return matches
}
