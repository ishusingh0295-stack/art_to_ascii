/**
 * Converts HTML-formatted (colored) or plain ASCII output into plain text.
 */
export function stripHtmlToPlainAscii(asciiOutput, coloredAscii) {
  if (!asciiOutput) return '';
  if (!coloredAscii) return asciiOutput;
  const div = document.createElement('div');
  return asciiOutput
    .split('\n')
    .map((line) => {
      div.innerHTML = line;
      return div.textContent || '';
    })
    .join('\n');
}

/**
 * Renders ASCII output onto an offscreen canvas and returns a PNG data URL.
 */
export function renderAsciiToDataUrl({
  asciiOutput,
  coloredAscii = false,
  asciiColor = '#ffffff',
  asciiOpacity = 100,
  fontFamily = 'monospace',
  bgColor = '#141414',
}) {
  if (!asciiOutput) return null;

  const lines = asciiOutput.split('\n');
  const fontSize = 11;
  const padding = 20;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `${fontSize}px ${fontFamily}`;

  const charW = ctx.measureText('M').width || fontSize * 0.6;
  const charH = fontSize * 0.62;

  let maxCols = 0;
  const parsedLines = [];

  if (coloredAscii) {
    const tempDiv = document.createElement('div');
    for (const lineHtml of lines) {
      tempDiv.innerHTML = lineHtml;
      const spans = tempDiv.querySelectorAll('span');
      if (spans.length > maxCols) maxCols = spans.length;
      const row = [];
      for (const span of spans) {
        row.push({ ch: span.textContent || ' ', color: span.style.color || '#cccccc' });
      }
      parsedLines.push(row);
    }
  } else {
    for (const line of lines) {
      if (line.length > maxCols) maxCols = line.length;
    }
  }

  // Cap canvas dimensions so very high-res ASCII still uploads fast
  const rawW = Math.max(120, Math.ceil(maxCols * charW + padding * 2));
  const rawH = Math.max(120, Math.ceil(lines.length * charH + padding * 2));
  const scale = Math.min(1, 1600 / Math.max(rawW, rawH));

  canvas.width = Math.round(rawW * scale);
  canvas.height = Math.round(rawH * scale);

  ctx.scale(scale, scale);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, rawW, rawH);

  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.textBaseline = 'top';

  if (coloredAscii) {
    for (let i = 0; i < parsedLines.length; i++) {
      const y = padding + i * charH;
      const row = parsedLines[i];
      for (let j = 0; j < row.length; j++) {
        ctx.fillStyle = row[j].color;
        ctx.fillText(row[j].ch, padding + j * charW, y);
      }
    }
  } else {
    ctx.fillStyle = asciiColor;
    ctx.globalAlpha = Math.max(0.05, Math.min(1, asciiOpacity / 100));
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], padding, padding + i * charH);
    }
    ctx.globalAlpha = 1.0;
  }

  return canvas.toDataURL('image/png');
}
