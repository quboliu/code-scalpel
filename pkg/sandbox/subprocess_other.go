//go:build !linux

package sandbox

import (
	"errors"
	"os"
	"os/exec"
	"strconv"
)

type subprocessStatus struct {
	code          int
	label         string
	resourceLimit bool
	maxRSSBytes   uint64
}

func configureSubprocessCommand(cmd *exec.Cmd) {
}

func killSubprocess(cmd *exec.Cmd) error {
	if cmd == nil || cmd.Process == nil {
		return nil
	}
	if err := cmd.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		return err
	}
	return nil
}

func subprocessExitStatus(state *os.ProcessState) subprocessStatus {
	if state == nil {
		return subprocessStatus{code: -1, label: "start_error"}
	}
	return subprocessStatus{code: state.ExitCode(), label: exitLabel(state.ExitCode())}
}

func exitLabel(code int) string {
	if code < 0 {
		return "unknown"
	}
	return strconv.Itoa(code)
}
