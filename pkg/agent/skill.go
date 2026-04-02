package agent

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

// Skill is a reusable analysis recipe that can be loaded from YAML files.
// It extends the hardcoded Strategy concept with dynamic loading and
// user-defined configurations.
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

// ToStrategy converts a Skill to a Strategy for execution by the engine.
func (s *Skill) ToStrategy() *Strategy {
	return &Strategy{
		Name:            s.Slug,
		Description:     s.Description,
		Steps:           s.Steps,
		SynthesisPrompt: s.SynthesisPrompt,
	}
}

// SkillLoader discovers and loads skills from directories.
type SkillLoader struct {
	dirs []string
}

// NewSkillLoader creates a loader that scans the given directories.
func NewSkillLoader(dirs ...string) *SkillLoader {
	return &SkillLoader{dirs: dirs}
}

// LoadAll reads all .yaml/.yml files from the configured directories.
func (l *SkillLoader) LoadAll() ([]*Skill, error) {
	var skills []*Skill
	for _, dir := range l.dirs {
		dirSkills, err := l.loadDir(dir)
		if err != nil {
			continue // skip unreadable dirs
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
			continue // skip invalid files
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

// SearchSkills filters skills by keyword across name, description, and tags.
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
