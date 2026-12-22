# Round Two submission checklist

Rules checked December 22, 2026. Review the [official contest rules](https://dev.to/page/presage-2026-12-09-contest-rules) and [challenge page](https://dev.to/challenges/presage-2026-12-09) before submitting.

## Eligibility and deliverables

- [ ] Confirm the individual entrant is at least 18 and eligible under the official rules. One entry per person, built for Round Two.
- [x] Public repository with local setup instructions.
- [x] SmartSpectra integration implemented in `server.mjs`, with a breathing-rate input mapped to interactive field tempo.
- [x] Verify live signal capture on the actual camera with a valid developer key and consent.
- [x] Record and review the demo showing SDK integration, consent, live breathing signal and interactive response. See `recordings/Respivane-SmartSpectra-Demo-v2.mp4` locally.
- [ ] Publish the DEV post using the challenge submission template and `#presagechallenge`. Include the public repository and accessible demo video links.
- [ ] Include the Consent and Data Handling section, covering capture consent, storage, sharing, retention, deletion, SDK telemetry and any optional AI services.
- [ ] Select Best Game or Interactive Experience if entering that category. The app is a creative interaction, not a diagnostic tool.
- [ ] Review the live submission and confirm it is visible before the deadline, December 27, 2026 at 11:59 PM Pacific.

## Suggested submission copy

**Respivane — a breathing-responsive generative art studio**

Respivane turns a live SmartSpectra breathing-rate estimate and relative chest trace into a point-field sculpture. With consent, a local camera supplies the signal. When trace samples are available, their smoothed relative position moves the timing indicator. The player captures a trace-shaped band by pressing Space inside the target window. During calibration, the indicator is paced by the rate and weaving waits for trace samples. Bands can be undone, cleared or exported as a local PNG. The standby field can be explored without a camera and does not display simulated readings.

**Consent and Data Handling**

Camera capture begins after an adult confirms informed consent. The app keeps the latest reading in server memory and recent samples in browser memory. Ending capture clears readings and history; derived artwork contours remain in browser memory until cleared or the page closes. Optional PNG exports and WebM recordings stay on the device until deleted. Recordings include the displayed rate and contain no camera feed or audio.

The SDK authenticates with Presage using the developer key. Telemetry is disabled in configuration. The [SDK privacy policy](https://presagetech.com/legal/privacy-policy#b) states that derived measurements and session metadata are still sent to Presage for automatic AI Insights, including processing by Anthropic. Camera images and video stay on the device. Presage says Insights are retained while the developer account is active and deleted within 60 days of closure, subject to exceptions. Requests can be sent to support@presagetech.com. Respivane sends no prompts and does not display Insights.

Add the actual public demo video link and repository link in the DEV template after verifying them. Do not submit a placeholder or claim a successful live capture without testing it.
