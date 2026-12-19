# Tone EQ

React web rewrite of Tone EQ — a 15-band graphic equalizer interface and live audio spectrum visualizer originally built for Android.

## Features

- Interactive 15-band logarithmic frequency response graph (25 Hz to 16 kHz, ±12 dB) with Gaussian curve interpolation and band bars
- Drag nodes directly on the canvas, use arrow keys, or adjust the horizontal gain slider for fine control
- Built-in presets: Flat, Bass, Vocal, and Bright
- A/B comparison slots and 30-step Undo/Redo history
- Local persistence via `localStorage` (including legacy 5-band interpolation)
- Optional live FFT spectrum visualizer powered by the Web Audio API (microphone input is analyzed locally and never recorded or routed to speakers)
- Bypass toggle, Audio Status dialog, Help dialog, and Visualizer Permission dialog

## Development

```sh
npm install
npm run dev
```

Build for production:

```sh
npm run build
```

## Browser note

Web browsers do not allow web apps to modify the global system output mix of other applications. In this web version, the 15-band Web Audio API `BiquadFilterNode` peaking filter chain processes the live microphone stream for real-time visualization (without playing it back to prevent feedback).
