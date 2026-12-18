export const maxName = 100;
export const maxBio = 500;
export function profileFields(name: unknown, bio: unknown) {
  if (typeof name !== 'string' || typeof bio !== 'string' ||
      name.length > maxName || bio.length > maxBio ||
      name.includes('\0') || bio.includes('\0')) return null;
  return { name: name.trim(), bio: bio.trim() };
}
