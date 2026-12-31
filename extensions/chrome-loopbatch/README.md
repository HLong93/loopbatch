# LoopBatch — Offline BPM Review

In `chrome://extensions`, enable Developer mode, choose **Load unpacked** and select **app/**. Pin LoopBatch and click its icon. No build or account is needed. Only the contents of `app/` belong in a distribution ZIP, with manifest.json at its root. This is an unpacked review candidate, not a published listing.

## Review a loop

Choose one Chrome-decodable audio file (up to 20 MB and 60 seconds). The estimator measures regular attacks in the first channel; it needs at least four beats. Sparse, sustained or syncopated material may produce no estimate or a different subdivision. Listen on repeat, compare with a tag such as `kick_70bpm.wav`, pick half or double time or type a value, then confirm. Choosing again replaces the current review. A failed decode clears the previous result and leaves the picker available.

The optional website step is separate: reselect WAV, MP3 or M4A files (free: 3 per batch, up to 8 MB and 30 seconds each) to preview names and export a ZIP. Neither the file nor the confirmed value carries over.

## Reproduce the checks

- `node --test test.mjs` checks synthetic impulses, silence, label handling and the MV3 resource/permission allowlist.
- Set `CHROME_EXE` to Chrome for Testing 151.0.7922.34 and run `python smoke.py` with Python Playwright installed. This opens the live website on explicit simulated button clicks. It uses a temporary profile, loads the unpacked worker and opens its review page directly. Check toolbar launch separately by hand.
- Frozen baseline: `80a113f` has no MV3 package, so zero cases are possible (structural baseline, not a measured run). Require all five: 90, 120 and 140 BPM within ±1; 140 tagged 70 with half-time selection; malformed WAV followed by a valid 120. Each must confirm and reach the fixed `/batch/` URL with zero pre-click HTTP(S) requests in the browser context. The last case reselects three synthetic WAVs and verifies ZIP integrity and count. Reject regressions.

## Privacy and permissions checklist

- No requested Chrome permissions or host access. The toolbar action creates a new extension page; it never reads tabs, history, websites, microphone, clipboard or account details.
- Only the file you select is read. Decoding, filename comparison and playback use local memory and a temporary blob URL. No extension storage, cookies, analytics, email field, uploads, remote code or third-party services. Closing the tab discards the review.
- The only external action is **Open LoopBatch /batch/**. It opens `https://audiobpmcalculator.com/batch/` without referrer, query, fragment or opener. The site receives a normal visit and has its own privacy practices. No referral identifier is added; unattributable store conversions are N/A.

## Chrome Web Store draft — English, not submitted

**Name:** LoopBatch — Offline BPM Review

**Summary:** Check a local loop’s tempo against its filename, compare half and double time, and review the beat by ear.

**Description:** Is that drum loop 70 or 140 BPM? Select a short loop to estimate its pulse offline. Compare the estimate with the BPM in its filename, listen on repeat and confirm the tempo you hear. You can type a correction or choose another file if Chrome cannot decode it. Your audio and filenames stay on your device.

For batch renaming, open LoopBatch in a separate tab and select your files again. Preview the names and download a ZIP. The website handles three files per batch for free. Website Pro is $4.99 once for up to 50 files per batch. Offline review does not require Pro.

**Single purpose:** Review the tempo of one locally selected audio loop. **Data collection:** None by the extension. **Permission justification:** No requested permissions. **Remote code:** None.
