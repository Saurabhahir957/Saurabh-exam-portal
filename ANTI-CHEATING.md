# Browser-based strict examination mode

The portal observes only its own page during an active attempt. It does not monitor camera, microphone, other apps, the device's files or screen, or clipboard contents. These signals are not proof of cheating.

## Computer
- Request fullscreen on the student's Start button gesture in supported desktop browsers. An explicit successfully activated fullscreen session arms the server's mode. If the exam's automatic integrity submission policy is enabled, five elapsed server seconds outside fullscreen while the exam remains visible and focused finalizes the attempt. Restoring fullscreen cancels the grace period. Unsupported, declined or background fullscreen is not treated as a fullscreen violation.
- Record focus loss over three seconds for review and suspend interaction while the desktop window is unfocused. Record a possible reduced viewport when it is under 88% of the available screen width. Window dimensions are not reliable proof of split screen or DevTools use.
- Restrict context menu, clipboard, print, source and inspection shortcuts when the browser delivers cancelable events. Preserve normal answer editing and assistive accessibility text selection.

## Phone and tablet
- Monitor browser page visibility as a proxy for backgrounding (when the OS reports it). Four-second background events are review indicators; five seconds or more count under the existing three-departure policy.
- Review possible reduced viewports, with keyboard/rotation exclusions; recommend portrait. Do not lock students out based on a resize or orientation signal alone.
- Browsers cannot lock the device foreground, intercept OS Home/Recents/Alt+Tab, prevent screenshots, identify calls, identify other apps/PiP, or reliably identify screen locking, split screen or DevTools.

## Server rules
- Heartbeat approximately every eight seconds while the browser can run; also on transitions. Supabase verifies the attempt owner, keeps the last server timestamp, and records connection gaps of at least 24 seconds for review. Background context raises review priority, not an automatic misconduct finding. A gap alone never submits an exam.
- On exams with automatic integrity submission enabled, three reported page departures lasting at least five seconds trigger server-side submission. Activated desktop fullscreen also has the separate five-second visible/focused rule.
- The original server deadline continues during all interruptions. No extra time is granted by leaving the page. Automatic submission preserves submitted answers and creates a result; examiner review remains available.
- Do not infer cheating from any browser signal alone. Actual behavior depends on browser capabilities, permission, connectivity, and background timer suspension.
