// SAIBA's standing chin sits 92 px below her crown. Bring it to 84 of
// the 234 px stance, giving those eight pixels back to the body. The
// pivot travels with the drawing, including poses with a raised sword.
// Sample whole pixels once when caching the texture to keep palette edges.
export function fitSaibaHead(
  { data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>,
  [cx, cy]: [number, number],
) {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height);
  const source = pixels.slice();
  for (let y = Math.max(0, cy - 84); y < Math.min(height, cy + 240); y++) {
    const dy = y - cy;
    // Ease back to normal at the collar, with a little extra shoulder
    // width. Lift the hem with the torso and keep the soles planted.
    const above = (dy + 84) / 48;
    const head = Math.max(0, Math.min(1, above, (116 - dy) / 32));
    const shoulders = Math.max(0, 1 - Math.abs(dy - 122) / 38);
    const below = (Math.min(height - 3, cy + 240) - y) / 40;
    const shift =
      Math.min(84, dy) * (8 / 84) * Math.max(0, Math.min(1, above, below));
    for (let x = Math.max(0, cx - 156); x < Math.min(width, cx + 156); x++) {
      // Fade before the outer wings and weapon tips.
      const dx = x - cx;
      const weight = Math.min(1, (156 - Math.abs(dx)) / 66);
      const u = Math.round(x + dx * (0.11 * head - 0.04 * shoulders) * weight);
      const v = Math.round(y + shift * weight);
      pixels[y * width + x] =
        u < 0 || u >= width || v < 0 || v >= height ? 0 : source[v * width + u];
    }
  }
}
