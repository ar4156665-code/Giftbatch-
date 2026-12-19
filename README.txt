GiftBatch Video Logo Maker

WHAT THIS IS
- A browser-based batch video logo tool.
- Position and resize the logo directly on a video preview by dragging it or its corner handles.
- Videos are processed locally in the visitor's browser using FFmpeg WebAssembly.
- No video upload/processing server is used.

BEFORE PUBLISHING
1. Publish the folder using GitHub Pages (free static hosting).
2. To change the shared access password, update its verifier in index.html before publishing.

IMPORTANT PASSWORD LIMITATION
This is a simple front-end gate, not secure authentication. It can be bypassed and its password verifier can be guessed. Do not use it for confidential/private content. Proper password protection requires a server-side access-control service.

PHONE / PERFORMANCE LIMITATIONS
- FFmpeg WebAssembly is memory- and CPU-intensive on phones.
- Process modest batches and keep the browser tab open and screen awake.
- Android may suspend/kill background tabs.
- Large 1080p/4K files or long videos may fail on devices with limited RAM.
- This implementation queues files one by one and downloads each completed output separately, avoiding storage of the whole batch in browser memory.
- The tool keeps source dimensions/frame rate by avoiding explicit scaling of the base video; video is re-encoded to H.264 CRF 18, audio is stream-copied when compatible.
- Logo chroma key defaults to green (#00FF00); adjust the key colour if the logo background differs.
- Browser support depends on WebAssembly and SharedArrayBuffer availability. If FFmpeg fails to load, try a current Chrome browser.

Each completed video is downloaded separately by the browser. Allow multiple downloads if Chrome asks.

CURRENT DEFAULTS
Logo width 22%, top margin 8%, right margin 5%.
