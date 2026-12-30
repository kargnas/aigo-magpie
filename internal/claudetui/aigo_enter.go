package claudetui

import "io"

// enterBehind types Enter right behind a message's words, with no wait for the prompt to show them: Claude Code takes
// its keys in order, and an Enter that comes while it takes a paste in is pressed once it has (2.1.337). An older one
// takes it for a part of the paste, or drops it: send, which goes by the transcript's row, presses it again then.
func (s *shim) enterBehind(enter bool) error {
	if !enter {
		return nil
	}
	_, err := io.WriteString(s.Term, "\r")
	return err
}

// sent is whether the message being sent has reached the transcript.
func (s *shim) sent() bool {
	s.rowsMu.Lock()
	defer s.rowsMu.Unlock()
	return s.rows > s.sending
}
