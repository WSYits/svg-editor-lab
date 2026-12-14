export function decimal(raw: string): number {
  const value = Number(raw);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(raw) || !Number.isFinite(value)) {
    throw new Error(`invalid number: ${raw}`);
  }
  return value;
}
