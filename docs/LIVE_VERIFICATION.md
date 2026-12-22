# Live verification

The local SmartSpectra session produced valid breathing-rate readings with the configured developer key after the camera consent step. The dashboard reported a live signal and verified SDK status. A timed weave produced a new band. The session was stopped after capture.

On December 22, a subsequent local camera run also verified the relative chest trace in provisional state, the Signal view at 1440 × 900 without page overflow, and a successful weave. Browser checks reported no page errors. This establishes functional input, not clinical accuracy or SDK-stable measurements.

The refreshed, visually reviewed demo is `recordings/Respivane-SmartSpectra-Demo-v2.mp4` locally. It includes the consent screen, SDK integration excerpt, live relative trace, field dispersion, reassembly and a successful weave. The earlier `Respivane-SmartSpectra-Demo.mp4` remains available. Both show live readings and exclude camera footage and API keys.

The trace-shaped band, undo and PNG export were exercised in an isolated browser with a test fixture. A later live-camera retry on December 22 obtained a SmartSpectra signal after approximately 25 seconds and successfully captured a trace-shaped band. The new `recordings/Respivane-SmartSpectra-Demo-v3.mp4` shows consent, the SDK pipeline, live signal, field dispersion, reassembly and weaving. The camera session was stopped after capture. The visually reviewed video is 23 seconds, 1080p, and contains no camera footage or API key.

Recordings and local production tools are ignored by Git. The demo has not been uploaded or submitted. Before publishing, review the footage for personal information and upload it to an accessible video host. Include its link and the public repository in the DEV submission.

The subsequent surface integration embeds bands in the point field's 3D coordinates and shares its projection and dispersion. Automated surface tests and an isolated browser fixture verified weaving, orbit, dispersion, reassembly, reset and undo. The v3 video predates this renderer change.

The v4 live session received a SmartSpectra signal after approximately 35 seconds and successfully wove a band. The recording shows rotation, dispersion and reassembly of the surface-integrated band. `recordings/Respivane-SmartSpectra-Demo-v4.mp4` was reviewed at 1920 × 1080, 25 fps, 24.32 seconds. Capture was stopped afterward. The video contains displayed breathing readings, but no camera footage, audio or API key. It remains local pending approval to share those readings publicly.
