export const passwordRule = 'Use 8–256 characters including at least one non-space character.';
export function validNewPassword(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 8 && value.length <= 256 && /\S/.test(value);
}
