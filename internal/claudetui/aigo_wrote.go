package claudetui

import "github.com/fsnotify/fsnotify"

// wrote ticks as Claude Code writes its transcript, or its tap a piece of a reply, so that tail reads a reply as it
// comes and not at its next look. Where the system can't tell, it is nil, which never ticks, and tail only looks.
func (s *shim) wrote(transcript string) (ticks <-chan struct{}, stop func()) {
	stop = func() {}
	if s.tap == nil || s.wsl != nil {
		return nil, stop
	}
	w, err := fsnotify.NewWatcher()
	if err != nil {
		return nil, stop
	}
	stop = func() { _ = w.Close() }
	if w.Add(s.tap.dir) != nil || w.Add(transcript) != nil {
		stop()
		return nil, stop
	}
	c := make(chan struct{}, 1)
	go func() {
		for open := true; open; {
			select {
			case _, open = <-w.Events:
			case _, open = <-w.Errors:
			}
			select {
			case c <- struct{}{}:
			default:
			}
		}
	}()
	return c, stop
}
