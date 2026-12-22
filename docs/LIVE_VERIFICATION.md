# Live verification

The local SmartSpectra session produced valid breathing-rate readings with the configured developer key after the camera consent step. The dashboard reported a live signal and verified SDK status. A timed weave produced a new band. The session was stopped after capture.

On December 22, a subsequent local camera run also verified the relative chest trace in provisional state, the Signal view at 1440 × 900 without page overflow, and a successful weave. Browser checks reported no page errors. This establishes functional input, not clinical accuracy or SDK-stable measurements.

The refreshed, visually reviewed demo is `recordings/Respivane-SmartSpectra-Demo-v2.mp4` locally. It includes the consent screen, SDK integration excerpt, live relative trace, field dispersion, reassembly and a successful weave. The earlier `Respivane-SmartSpectra-Demo.mp4` remains available. Both show live readings and exclude camera footage and API keys.

The latest trace-shaped band, undo and PNG export were exercised in an isolated browser with a test fixture. Subsequent live-camera attempts did not obtain a usable signal before timeout. The v2 recording predates these changes, so a fresh live recording is recommended for the final submission.

Recordings and local production tools are ignored by Git. The demo has not been uploaded or submitted. Before publishing, review the footage for personal information and upload it to an accessible video host. Include its link and the public repository in the DEV submission.
