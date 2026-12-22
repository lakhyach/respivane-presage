# Respivane

**A consent-first, breathing-responsive generative art studio built with Presage SmartSpectra.**

Respivane turns a live camera-derived breathing-rate estimate into the tempo of an interactive 3D point field. Players time a button press to the moving phase window to weave a band into the field. The experience is creative entertainment and is not a medical device.

## Features

- Live SmartSpectra breathing-rate input controls animation tempo.
- A timing interaction with visible phase feedback and locally generated bands.
- An explicitly labeled sample mode for exploring without a camera or API key.
- Camera consent, session controls, live signal history and stale-signal handling.
- Optional local WebM recording of the canvas for a challenge demonstration.
- Responsive, black-and-silver console with keyboard controls and reduced-motion support.
- Field, Signal and Session views fit desktop viewports of at least 900 × 600. Smaller screens scroll naturally to preserve readable controls.
- Orbit the existing point field by dragging or using the arrow keys. Scroll or use +/− to zoom, and select **Reset view** or press 0 to restore the original view.

## Quick start

Requirements are Node.js 22.9 or newer, npm, a supported camera and a SmartSpectra developer API key. Node 24 LTS is recommended by the SDK. The SDK supports Windows x64, macOS Apple Silicon, and Linux x64/ARM64 with glibc 2.35 or newer.

```bash
npm ci
```

Copy `.env.example` to `.env` and set `SMARTSPECTRA_API_KEY` to your own key. Keep the file private. The SDK packages can be several hundred MB because they include native runtimes for multiple platforms.

```bash
npm start
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Select **Start live session**, read the consent notice, check the consent box and start the camera. Wait for a signal, then select **Weave band** or press Space when the indicator enters the center window. Select **End session** to release the camera. **Sample preview** works without camera access and is always labeled simulated.

Set `PORT` in the environment to use a different local port. Restart the server after changing configuration.

## How it works

```mermaid
flowchart LR
  C[Local camera] --> S[SmartSpectra Node SDK]
  S -->|Breathing metrics| N[Local Node server]
  N -->|Server-sent events| B[Browser console]
  B --> F[Tempo and interactive point field]
  F --> R[Optional local canvas recording]
```

The SDK runs in the local Node process. The browser receives the latest rate through a loopback event stream. Tempo is bounded for playability without changing the displayed measurement. The app stops using a signal after 20 seconds without a valid update.

## Consent and data handling

- Camera capture starts only after explicit consent in the app. End the session to stop capture.
- The app does not persist camera frames or breathing readings. The current reading is held in server memory, and a short history is kept in browser memory until the session is reset or the page is closed.
- SmartSpectra authenticates with the developer API key. The app sets `enableTelemetry: false` to disable SDK session and device-readiness telemetry. Review the [Presage privacy documentation](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) for provider data practices and retention.
- Recording is opt-in and downloads the canvas as a local WebM file. It does not record camera video or audio. Review the file before sharing it.
- No optional AI service is integrated. Do not enter or publish another person's biometric data.

## Verification

```bash
npm test
node --check server.mjs
node --check public/app.js
```

Automated tests cover parsing, tempo bounds and timing scores. Live capture requires a working camera, OS permission and valid API key. Sample preview and unit tests cannot establish that live capture works on a particular machine.

The Signal view distinguishes a loaded API configuration from live SDK validation. Start a consented live session to verify the key and signal together. A rejected key or unauthorized metric is reported separately from camera errors. No camera is opened by the sample preview.

## Challenge submission

See [the submission checklist](docs/CHALLENGE_SUBMISSION.md). The [Round Two rules](https://dev.to/page/presage-2026-12-09-contest-rules) require a published DEV submission, public repository, live SDK signal and demonstration video. This repository alone is not a submitted entry.

## Troubleshooting

- **API configuration missing** — check the name in `.env` and restart the server.
- **No live signal** — check camera permissions, lighting, camera framing and the SDK key. Close other applications using the camera.
- **Native runtime fails to load** — check the supported platform and Linux glibc version, then reinstall with `npm ci`.
- **Recording unavailable** — use a browser with Canvas CaptureStream and MediaRecorder WebM support.

## Project layout

```text
server.mjs           Local SDK session, HTTP and event stream
engine.mjs           Signal parsing, tempo and timing logic
public/              Console UI, canvas renderer and brand mark
test/                Node test suite
docs/                Challenge readiness and submission guidance
```

## References

- [Presage SmartSpectra Node.js metrics](https://presagetech.com/docs/smartspectra-sdk/nodejs/metrics)
- [SmartSpectra SDK privacy](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy)
- [DEV challenge page](https://dev.to/challenges/presage-2026-12-09)
