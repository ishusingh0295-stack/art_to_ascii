export const DEFAULT_ASCII = "#####********+++++++++=========--------:::::::::..";
export const GRAY_RAMP_BALANCED = '$@08GCLft1i;:.,:;i1tfLCG0 ';
export const GRAY_RAMP_DARK = '$@08;:.,:;i1tfLCG0 ';

export const ASCII_PRESETS = [
  { name: 'Standard', chars: "#####********+++++++++=========--------:::::::::.." },
  { name: 'Balanced', chars: '$@08GCLft1i;:.,:;i1tfLCG0 ' },
  { name: 'Dark', chars: '$@08;:.,:;i1tfLCG0 ' },
  { name: 'Gradient', chars: ' .:-=+*#%@' },
  { name: 'Dense', chars: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/|()1{}?-_+~<>i!lI;:,". ' },
  { name: 'Blocks', chars: '█▓▒░ ' },
  { name: 'Minimal', chars: '@# .' },
  { name: 'Binary', chars: '10 ' },
  { name: 'Dots', chars: '●◉◎○ ' },
];

// ─── Brightness calculation ───────────────────────────────────────────────────

export const getBrightnessImage = (r, g, b) => (r + g + b) / 3.0;
export const getBrightnessVideo = (r, g, b) => 0.334 * r + 0.333 * g + 0.333 * b;

// ─── Pixel adjustments ───────────────────────────────────────────────────────

export const adjustPixel = (gray, opts = {}) => {
  const { brightness = 1.0, contrast = 1.0, invert = false } = opts;
  let v = gray * brightness;
  v = (v - 128) * contrast + 128;
  if (invert) v = 255 - v;
  return Math.max(0, Math.min(255, v));
};

// ─── Character mapping ────────────────────────────────────────────────────────

export const getCharForGray = (gray, asciiString) => {
  const index = Math.round((gray / 255) * (asciiString.length - 1));
  return asciiString.charAt(Math.min(index, asciiString.length - 1));
};

// Legacy compat
export const getCharacterForGrayScale = (grayScale, asciiString, isVideo = false) => {
  return getCharForGray(grayScale, asciiString);
};

export const DITHER_MODES = [
  { id: 'none', label: 'None', description: 'Standard nearest-character mapping' },
  { id: 'floyd-steinberg', label: 'Floyd–Steinberg', description: 'Smooth error diffusion for gradients & photos' },
  { id: 'atkinson', label: 'Atkinson', description: 'Crisp high-contrast diffusion (classic Mac style)' },
  { id: 'bayer', label: 'Bayer 4×4', description: 'Ordered crosshatch matrix (fast, retro pattern)' },
];

const BAYER_4X4 = [
   0 / 16 - 0.5,  8 / 16 - 0.5,  2 / 16 - 0.5, 10 / 16 - 0.5,
  12 / 16 - 0.5,  4 / 16 - 0.5, 14 / 16 - 0.5,  6 / 16 - 0.5,
   3 / 16 - 0.5, 11 / 16 - 0.5,  1 / 16 - 0.5,  9 / 16 - 0.5,
  15 / 16 - 0.5,  7 / 16 - 0.5, 13 / 16 - 0.5,  5 / 16 - 0.5,
];

/**
 * Applies in-place dithering to a [0, 255] Float32Array luminance buffer
 * quantized to `asciiLen + 1` discrete character levels.
 */
export const applyDithering = (grayBuf, width, height, asciiLen, mode = 'none', strength = 1.0) => {
  if (!mode || mode === 'none' || asciiLen <= 0 || strength <= 0) return grayBuf;

  const step255 = 255 / asciiLen;

  if (mode === 'bayer') {
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const bayerRow = (y & 3) << 2;
      for (let x = 0; x < width; x++) {
        const idx = rowOff + x;
        const offset = BAYER_4X4[bayerRow | (x & 3)] * step255 * strength;
        let v = grayBuf[idx] + offset;
        if (v < 0) v = 0; else if (v > 255) v = 255;
        grayBuf[idx] = v;
      }
    }
    return grayBuf;
  }

  const inv255 = asciiLen / 255;

  if (mode === 'floyd-steinberg') {
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const hasNextRow = y + 1 < height;
      for (let x = 0; x < width; x++) {
        const idx = rowOff + x;
        let oldVal = grayBuf[idx];
        if (oldVal < 0) oldVal = 0; else if (oldVal > 255) oldVal = 255;
        const newVal = Math.round(oldVal * inv255) * step255;
        grayBuf[idx] = newVal;

        const err = (oldVal - newVal) * strength;
        if (x + 1 < width) grayBuf[idx + 1] += err * 0.4375;
        if (hasNextRow) {
          const nextRow = idx + width;
          if (x > 0) grayBuf[nextRow - 1] += err * 0.1875;
          grayBuf[nextRow] += err * 0.3125;
          if (x + 1 < width) grayBuf[nextRow + 1] += err * 0.0625;
        }
      }
    }
    return grayBuf;
  }

  if (mode === 'atkinson') {
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const hasRow1 = y + 1 < height;
      const hasRow2 = y + 2 < height;
      for (let x = 0; x < width; x++) {
        const idx = rowOff + x;
        let oldVal = grayBuf[idx];
        if (oldVal < 0) oldVal = 0; else if (oldVal > 255) oldVal = 255;
        const newVal = Math.round(oldVal * inv255) * step255;
        grayBuf[idx] = newVal;

        const e = (oldVal - newVal) * strength * 0.125;
        if (x + 1 < width) grayBuf[idx + 1] += e;
        if (x + 2 < width) grayBuf[idx + 2] += e;
        if (hasRow1) {
          const r1 = idx + width;
          if (x > 0) grayBuf[r1 - 1] += e;
          grayBuf[r1] += e;
          if (x + 1 < width) grayBuf[r1 + 1] += e;
        }
        if (hasRow2) {
          grayBuf[idx + width * 2] += e;
        }
      }
    }
    return grayBuf;
  }

  return grayBuf;
};

// ─── Sobel edge detection ─────────────────────────────────────────────────────

function sobelOnData(data, width, height) {
  // Build grayscale array
  const g = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    g[p] = (data[i] + data[i + 1] + data[i + 2]) / 3;
  }

  const result = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const gx =
        -g[(y - 1) * width + (x - 1)] + g[(y - 1) * width + (x + 1)]
        - 2 * g[y * width + (x - 1)] + 2 * g[y * width + (x + 1)]
        - g[(y + 1) * width + (x - 1)] + g[(y + 1) * width + (x + 1)];
      const gy =
        g[(y - 1) * width + (x - 1)] + 2 * g[(y - 1) * width + x] + g[(y - 1) * width + (x + 1)]
        - g[(y + 1) * width + (x - 1)] - 2 * g[(y + 1) * width + x] - g[(y + 1) * width + (x + 1)];
      result[p] = Math.min(255, Math.sqrt(gx * gx + gy * gy));
    }
  }
  return result;
}

// ─── Image → ASCII ────────────────────────────────────────────────────────────

export const convertImageToAscii = (img, asciiString, width, height, opts = {}) => {
  const {
    invertBrightness = false,
    brightness = 1.0,
    contrast = 1.0,
    edgeDetection = false,
    coloredAscii = false,
    aspectRatioCorrection = true,
    dithering = 'none',
    ditherStrength = 1.0,
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false }); // Optimization

  const yScale = aspectRatioCorrection ? 0.5 : 1;
  ctx.scale(width / img.width, (height / img.height) * yScale);
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let edgeMap = null;
  if (edgeDetection) {
    edgeMap = sobelOnData(data, width, height);
  }

  const renderH = Math.floor(height * yScale);
  const renderW = width;
  const asciiLen = asciiString.length - 1;

  // Build adjusted luminance buffer so dithering can operate across neighbors
  const grayBuf = new Float32Array(renderW * renderH);
  for (let i = 0; i < renderH; i++) {
    const rowOffset = i * width;
    const bufOffset = i * renderW;
    for (let j = 0; j < renderW; j++) {
      const idx = rowOffset + j;
      let rawGray;
      if (edgeDetection && edgeMap) {
        rawGray = edgeMap[idx];
      } else {
        const off = idx << 2;
        rawGray = (data[off] + data[off + 1] + data[off + 2]) / 3.0;
      }

      let v = rawGray * brightness;
      v = (v - 128) * contrast + 128;
      if (invertBrightness) v = 255 - v;
      if (v < 0) v = 0; else if (v > 255) v = 255;
      grayBuf[bufOffset + j] = v;
    }
  }

  if (dithering && dithering !== 'none') {
    applyDithering(grayBuf, renderW, renderH, asciiLen, dithering, ditherStrength);
  }

  const output = [];

  for (let i = 0; i < renderH; i++) {
    let rowStr = '';
    const rowOffset = i * width;
    const bufOffset = i * renderW;
    for (let j = 0; j < renderW; j++) {
      const v = grayBuf[bufOffset + j];
      const charIdx = Math.round((v / 255) * asciiLen);
      const char = asciiString[Math.max(0, Math.min(asciiLen, charIdx))] || ' ';

      if (coloredAscii) {
        const off = (rowOffset + j) << 2;
        const r = data[off], g = data[off + 1], b = data[off + 2];
        const safe = char === '<' ? '&lt;' : char === '>' ? '&gt;' : char === '&' ? '&amp;' : char;
        rowStr += `<span style="color:rgb(${r},${g},${b})">${safe}</span>`;
      } else {
        rowStr += char;
      }
    }
    output.push(rowStr);
  }

  return output.join('\n');
};

// ─── Video grayscale extraction ───────────────────────────────────────────────

export const convertToGrayScales = (context, width, height, opts = {}) => {
  const {
    invertBrightness = false,
    brightness = 1.0,
    contrast = 1.0,
    dithering = 'none',
    ditherStrength = 1.0,
    asciiLen = 10,
  } = opts;
  const imageData = context.getImageData(0, 0, width, height);
  const d = imageData.data;
  const len = d.length;
  const grayScales = new Float32Array(len >> 2); // Use typed array for speed

  for (let i = 0, p = 0; i < len; i += 4, p++) {
    // Inlined getBrightnessVideo
    const raw = 0.334 * d[i] + 0.333 * d[i + 1] + 0.333 * d[i + 2];

    // Inlined adjustPixel
    let v = raw * brightness;
    v = (v - 128) * contrast + 128;
    if (invertBrightness) v = 255 - v;
    if (v < 0) v = 0; else if (v > 255) v = 255;

    grayScales[p] = v;
  }

  if (dithering && dithering !== 'none') {
    applyDithering(grayScales, width, height, asciiLen, dithering, ditherStrength);
  }

  return grayScales;
};

export const drawVideoAscii = (data, width, asciiString, isColor = false, opts = {}) => {
  const asciiLen = asciiString.length - 1;
  const output = [];
  let rowStr = '';

  if (isColor) {
    const {
      invertBrightness = false,
      brightness = 1.0,
      contrast = 1.0,
      dithering = 'none',
      ditherStrength = 1.0,
    } = opts;
    const pixelCount = data.length >> 2;
    const useDither = dithering && dithering !== 'none';
    const hasAdjustments = useDither || invertBrightness || brightness !== 1.0 || contrast !== 1.0;

    let grayBuf = null;
    if (hasAdjustments) {
      const height = Math.max(1, Math.floor(pixelCount / width));
      grayBuf = new Float32Array(pixelCount);
      for (let i = 0, p = 0; i < data.length; i += 4, p++) {
        let v = (0.334 * data[i] + 0.333 * data[i + 1] + 0.333 * data[i + 2]) * brightness;
        v = (v - 128) * contrast + 128;
        if (invertBrightness) v = 255 - v;
        if (v < 0) v = 0; else if (v > 255) v = 255;
        grayBuf[p] = v;
      }
      if (useDither) {
        applyDithering(grayBuf, width, height, asciiLen, dithering, ditherStrength);
      }
    }

    // data is ImageData.data (Uint8ClampedArray)
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const gray = grayBuf ? grayBuf[p] : (0.334 * r + 0.333 * g + 0.333 * b);
      const charIdx = Math.round((gray / 255) * asciiLen);
      const char = asciiString[Math.max(0, Math.min(asciiLen, charIdx))] || ' ';
      const safe = char === '<' ? '&lt;' : char === '>' ? '&gt;' : char === '&' ? '&amp;' : char;
      rowStr += `<span style="color:rgb(${r},${g},${b})">${safe}</span>`;

      if ((p + 1) % width === 0) {
        output.push(rowStr);
        rowStr = '';
      }
    }
  } else {
    // data is grayScales (Float32Array)
    for (let i = 0; i < data.length; i++) {
      const gray = data[i];
      const charIdx = Math.round((gray / 255) * asciiLen);
      rowStr += asciiString[Math.max(0, Math.min(asciiLen, charIdx))] || ' ';

      if ((i + 1) % width === 0) {
        output.push(rowStr);
        rowStr = '';
      }
    }
  }
  return output.join('\n');
};
