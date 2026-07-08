//go:build linux

package sandbox

import (
	"errors"
	"os"
	"os/exec"
	"strconv"
	"syscall"
)

type subprocessStatus struct {
	code          int
	label         string
	resourceLimit bool
	maxRSSBytes   uint64
}

func configureSubprocessCommand(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
}

func killSubprocess(cmd *exec.Cmd) error {
	if cmd == nil || cmd.Process == nil {
		return nil
	}
	if err := syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL); err != nil && !errors.Is(err, os.ErrProcessDone) && err != syscall.ESRCH {
		return err
	}
	return nil
}

func subprocessExitStatus(state *os.ProcessState) subprocessStatus {
	if state == nil {
		return subprocessStatus{code: -1, label: "start_error"}
	}
	status := subprocessStatus{code: state.ExitCode(), label: exitLabel(state.ExitCode())}
	if usage, ok := state.SysUsage().(*syscall.Rusage); ok && usage != nil && usage.Maxrss > 0 {
		status.maxRSSBytes = uint64(usage.Maxrss) * 1024
	}
	if waitStatus, ok := state.Sys().(syscall.WaitStatus); ok && waitStatus.Signaled() {
		sig := waitStatus.Signal()
		status.code = -1
		status.label = "signal:" + sig.String()
		switch sig {
		case syscall.SIGXCPU, syscall.SIGXFSZ:
			status.resourceLimit = true
		}
	}
	return status
}

func exitLabel(code int) string {
	if code < 0 {
		return "unknown"
	}
	return strconv.Itoa(code)
}
