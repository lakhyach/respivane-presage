# Veyra · Respiratory Field Studio

Veyra is an interactive generative field studio for the Presage SmartSpectra SDK Challenge, Round Two. A live breathing-rate signal controls the speed of a moving timing ring. Press Space or select **Weave a band** near the center of its cycle to add a color to the pattern.

## Requirements

- Node.js 22 or newer and npm
- A supported camera and operating system (Windows x64, macOS Apple Silicon, or supported Linux)
- A SmartSpectra developer API key

## Run locally

1. Run `npm ci`.
2. Copy `.env.example` to `.env` and set `SMARTSPECTRA_API_KEY` to your own key. Never commit this file.
3. Run `npm start` and open http://127.0.0.1:4173.
4. Select **Start live session**, read the consent dialog, and explicitly consent. Allow camera access in the operating system if prompted.
5. Wait for a usable signal. Use **End session** to release the camera.

**Sample preview** runs a clearly labeled synthetic interface preview without the SDK or camera. It does not qualify as a live challenge demonstration.

## SmartSpectra integration

The local Node process starts `SmartSpectraSDK` only after consent. It requests `breathingMetrics`, decodes the SDK's metrics event, and sends the latest breathing rate to the local browser over server-sent events. The browser uses it to set animation tempo; timing scores measure interaction timing only. Missing or stale readings disable play. The app never treats breathing rate as a diagnosis or measure of performance.

## Consent and data handling

The app shows a consent dialog before opening the local camera. Camera frames are processed by the SDK in the local process. This application does not save frames or readings to disk or send them to an external application service. The rate exists temporarily in memory and is cleared when the session ends. SmartSpectra uses the developer key for authentication with Presage. SDK telemetry is explicitly disabled with `enableTelemetry: false`. Review the [SDK privacy documentation](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy) for provider behavior and limitations. No optional AI service is used.

**Record live demo** records only the canvas into a local WebM download. Recording is opt-in, stops when the signal becomes unavailable, and does not include camera video or the numeric breathing rate. The recording shows the live indicator and interactive response. Review it before sharing publicly.

## Verification

Run `npm test` for signal parsing, tempo mapping and scoring tests. A real camera and valid key are required to verify live SDK capture. No synthetic preview is presented as live data.

## References

- [Challenge rules](https://dev.to/page/presage-2026-12-09-contest-rules)
- [SmartSpectra Node.js SDK](https://presagetech.com/docs/smartspectra-sdk/nodejs)
