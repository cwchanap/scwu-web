// An entry's place in the payload: its offset and its length.
export type PackRange = [offset: number, length: number];
export interface Pack {
  images: Record<string, PackRange>;
  sounds: Record<string, PackRange>;
  payload: Uint8Array<ArrayBuffer>;
}

// A pack is a little-endian u32 header length, the UTF-8 JSON header (each
// cache key's range), then the payload that the ranges are relative to.
export function parsePack(buffer: ArrayBuffer): Pack {
  if (buffer.byteLength < 4)
    throw new Error('pack is shorter than its length prefix');
  const headerEnd = 4 + new DataView(buffer).getUint32(0, true);
  if (headerEnd > buffer.byteLength)
    throw new Error('pack header runs past the file');
  const header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 4, headerEnd - 4)),
  );
  const isTable = (table: unknown) =>
    typeof table === 'object' && table !== null && !Array.isArray(table);
  if (!isTable(header?.images) || !isTable(header?.sounds))
    throw new Error('pack header lacks its images or sounds table');
  const { images, sounds }: Omit<Pack, 'payload'> = header;
  const payload = new Uint8Array(buffer, headerEnd);
  for (const [key, range] of [
    ...Object.entries(images),
    ...Object.entries(sounds),
  ]) {
    const [offset, length] = Array.isArray(range) ? range : [NaN, NaN];
    if (
      !Number.isSafeInteger(offset) ||
      !Number.isSafeInteger(length) ||
      offset < 0 ||
      length < 0 ||
      offset + length > payload.length
    )
      throw new Error(`pack entry ${key} lies outside the payload`);
  }
  return { images, sounds, payload };
}

// An entry's bytes: a view into the payload, not a copy.
export const bytesOf = (
  pack: Pack,
  range: PackRange,
): Uint8Array<ArrayBuffer> =>
  pack.payload.subarray(range[0], range[0] + range[1]);
