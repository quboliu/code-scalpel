package main

import (
	"fmt"
	"net/http"
	"os"
	"time"
)

const healthURL = "http://localhost:8080/health"

func main() {
	os.Exit(run())
}

func run() int {
	client := http.Client{Timeout: 2 * time.Second}

	resp, err := client.Get(healthURL)
	if err != nil {
		fmt.Fprintf(os.Stderr, "healthcheck request failed: %v\n", err)
		return 1
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		fmt.Fprintf(os.Stderr, "healthcheck returned status %d\n", resp.StatusCode)
		return 1
	}
	return 0
}
