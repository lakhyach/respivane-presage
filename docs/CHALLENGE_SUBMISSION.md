# Round Two submission checklist

Rules checked December 22, 2026. Review the [official contest rules](https://dev.to/page/presage-2026-12-09-contest-rules) and [challenge page](https://dev.to/challenges/presage-2026-12-09) before submitting.

## Eligibility and deliverables

- [ ] Confirm the individual entrant is at least 18 and eligible under the official rules. One entry per person, built for Round Two.
- [x] Public repository with local setup instructions.
- [x] SmartSpectra integration implemented in `server.mjs`, with a breathing-rate input mapped to interactive field tempo.
- [ ] Verify live signal capture on the actual camera with a valid developer key and consent.
- [ ] Record a demo video showing the SDK integration, consent, live breathing signal and interactive response. Sample mode is insufficient.
- [ ] Publish the DEV post using the challenge submission template and `#presagechallenge`. Include the public repository and accessible demo video links.
- [ ] Include the Consent and Data Handling section, covering capture consent, storage, sharing, retention, deletion, SDK telemetry and any optional AI services.
- [ ] Select Best Game or Interactive Experience if entering that category. The app is a creative interaction, not a diagnostic tool.
- [ ] Review the live submission and confirm it is visible before the deadline, December 27, 2026 at 11:59 PM Pacific.

## Suggested submission copy

**Respivane — a breathing-responsive generative art studio**

Respivane turns a live SmartSpectra breathing-rate estimate into the tempo of a point field. With consent, a local camera supplies the signal. The player watches a phase indicator and adds a band by pressing Space inside the target window. A sample mode lets visitors explore the interface without granting camera access.

**Consent and Data Handling**

Camera capture begins only after an explicit consent step. The app keeps the latest reading in server memory and recent samples in browser memory. Ending the session clears the server reading and resets the browser history. The app does not save camera frames or send readings to an external application service. The SDK authenticates with Presage using the developer key. SDK telemetry is disabled in configuration. Optional canvas recording downloads a local WebM; it contains no camera feed or audio. No optional AI service is used. See the [SDK privacy documentation](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) for provider practices.

Add the actual public demo video link and repository link in the DEV template after verifying them. Do not submit a placeholder or claim a successful live capture without testing it.
