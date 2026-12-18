// Accept only an inline, bounded raster thumbnail. External URLs and SVGs are disallowed.
export function validAvatar(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 400_000) return false;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const png = Buffer.from(match[1], 'base64');
  if (png.length < 45 || png.toString('base64') !== match[1] ||
      png.subarray(0,16).toString('hex') !== '89504e470d0a1a0a0000000d49484452' ||
      png.subarray(-12).toString('hex') !== '0000000049454e44ae426082') return false;
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  return width > 0 && width <= 256 && height > 0 && height <= 256;
}
