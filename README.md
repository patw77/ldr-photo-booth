# Together

A web-based photo booth for long-distance couples — take photos together in real time, from two different places, and turn them into a photo strip you both get to keep.

**Live:** https://ldr-photo-booth.vercel.app/

## What it does

- **Two-person live booth** — one person creates a room, the other joins with an invite link or room code. Both cameras stream peer-to-peer, so you see each other side by side in the booth.
- **6-shot auto sequence** — pick your interval, hit start, and the booth counts down and fires six shots automatically. No one has to play photographer.
- **Collaborative review** — after the shoot, both people review the same set together. Either person can mark a shot for retake, request one, and accept or decline the other's request. Nobody moves on to styling until you're both ready.
- **Photo strip builder** — choose a 3, 4, or 6 photo layout, crop each slot individually, and style the strip with filters, color swatches, and border patterns.
- **Live background removal** — while you're in the booth, both camera feeds have their background removed in real time and replaced with plain white, so you both appear on the same clean backdrop in every shot.
- **High-res download** — export the finished strip at full resolution.
- **Privacy first** — camera streams travel over encrypted WebRTC, peer-to-peer whenever possible (through an encrypted relay only when a direct connection isn't possible), and are never stored on a server. Consent screen up front, with terms and privacy policy pages.

## Tech stack

- **Frontend:** vanilla HTML, CSS, and JavaScript — no framework, no build step
- **Real-time:** PeerJS / WebRTC for camera streaming, using the free PeerJS Cloud server for signaling and TURN relay
- **Image processing:** MediaPipe Selfie Segmentation for live background removal, Canvas API for compositing and export
- **Hosting:** Vercel (frontend); signaling and TURN relay via the free PeerJS Cloud service

## Project structure

The app is split into focused modules rather than one large script:

| File | Responsibility |
| --- | --- |
| `state.js` | Shared app state and phase transitions |
| `camera.js` | Camera access, video setup, frame capture |
| `peer.js` | PeerJS connection, room codes, message passing |
| `shoot.js` | Countdown and the 6-shot sequence |
| `review.js` | Collaborative review phase |
| `retake.js` | Retake marking, requests, and accept/decline flow |
| `strip.js` | Layout, cropping, filters, and strip export |
| `ui.js` | Screen rendering and DOM wiring |

## Running locally

```bash
git clone https://github.com/patw77/ldr-photo-booth.git
cd ldr-photo-booth
```

There's no build step — serve the folder with any static server:

```bash
npx serve .
```

The app connects through the free PeerJS Cloud server by default, so you don't need to run your own signaling server. Camera access requires HTTPS or `localhost`.

## Status

This is a personal project and mostly a fun one — built for the specific problem of wanting photo booth pictures with someone who isn't in the same room. Actively tinkered with, occasionally broken, not a commercial product.

## Author

Built by [patw77](https://github.com/patw77).