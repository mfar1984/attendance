/**
 * A ringgit figure as whole sen: two decimal places in, an integer out. Prisma's Decimal, a string
 * or a number; `toPrecision(12)` first so 1234.565 * 100 is read as 123456.5, not 123456.49999.
 */
export function senOf(value: number | string | { toString(): string }): number {
  const number = typeof value === 'number' ? value : Number(String(value));
  return Math.round(Number((number * 100).toPrecision(12)));
}
