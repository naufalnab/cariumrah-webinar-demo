# Video Optimization Report — CU-MK-004 V002

## Source Asset
- **Master Input:** `CU-WEB-HERO-001_scroll_1080p.mp4` (copied as `assets/hero/hero-desktop.mp4`)
- **Resolution:** 1920 × 1080
- **Duration:** 10.000 seconds
- **Frame Rate:** 24 FPS (240 frames)
- **Codec:** H.264 (`avc1`)
- **Keyframe Interval:** 20 keyframes (0.5s / 12 frames GOP)
- **Audio Streams:** 0 (audio removed)
- **Fast-Start:** `moov` atom precedes `mdat`
- **File Size:** 7,188,488 bytes (7.19 MB)

## Mobile Derivative
Generated with `imageio-ffmpeg` (`ffmpeg-win-x86_64-v9.0.2.exe`):

```powershell
ffmpeg -y -i assets/hero/CU-WEB-HERO-001_scroll_1080p.mp4 `
  -map 0:v:0 -an `
  -vf "scale=1280:720:flags=lanczos,fps=24" `
  -c:v libx264 -preset slow -crf 26 `
  -pix_fmt yuv420p -g 12 -keyint_min 12 -sc_threshold 0 `
  -movflags +faststart assets/hero/hero-mobile.mp4
```

- **Output:** `assets/hero/hero-mobile.mp4`
- **Resolution:** 1280 × 720
- **Duration:** 10.000 seconds
- **Frame Rate:** 24 FPS (240 frames)
- **Keyframe Interval:** 20 keyframes (0.5s / 12 frames GOP)
- **Audio Streams:** 0
- **Fast-Start:** `moov` atom precedes `mdat`
- **File Size:** 3,594,439 bytes (3.59 MB — within 2–4 MB mobile budget)

## Static Frame Fallbacks
- `assets/hero/first-frame.webp`: 1920 × 1080, 192,516 bytes (188 KB)
- `assets/hero/last-frame.webp`: 1920 × 1080, 271,444 bytes (265 KB)

## Loading Strategy
- Initial paint renders `first-frame.webp` immediately with `fetchpriority="high"` and `<link rel="preload" as="image">`.
- `js/cinematic-scroll.js` selects **only one** video source (`hero-mobile.mp4` for `<= 768px`, `hero-desktop.mp4` for `> 768px`), verified via Playwright network logs.
- `navigator.connection.saveData` and `prefers-reduced-motion: reduce` skip video download and display the static poster.
