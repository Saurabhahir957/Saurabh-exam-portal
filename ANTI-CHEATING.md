# Anti-Cheating & Privacy-Respecting Examination Integrity

## Browser-Based Integrity Signals
- **Tab Switch & Visibility (`visibilitychange`)**: Logged with timestamp and confidence (`high`).
- **Window Focus Loss (`blur`)**: Deduplicated within 1.5 seconds of `visibilitychange` to avoid double-counting.
- **Fullscreen Exit (`fullscreenchange`)**: Logged when exiting fullscreen during an active attempt.
- **Split-Screen & Floating-Window Detection (`resize` / `visualViewport`)**: Flags suspicious viewport width reductions (`> 28%` on desktop/tablet) while differentiating normal mobile virtual keyboard opening and screen rotation.

## Mandatory Automatic Submission Policy
- **1st Verified Violation**: Warning (`2` remaining).
- **2nd Verified Violation**: Final Warning (`1` remaining).
- **3rd Verified Violation**: Mandatory Automatic Submission on the server; locks attempt and logs submission reason.
- **Deadline Reached**: Server-authoritative automatic finalization.

## Fair Review & Honest Limitations
Browser-based websites cannot identify external applications, completely block OS screenshots, or prevent all forms of misconduct. Integrity events are suspicion signals for fair faculty review and do not automatically establish academic misconduct.
