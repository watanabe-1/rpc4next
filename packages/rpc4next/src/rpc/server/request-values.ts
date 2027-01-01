export const entriesToNullPrototypeObject = <TValue>(
  entries: Iterable<readonly [string, TValue]>,
): Record<string, TValue> => {
  const result: Record<string, TValue> = Object.create(null);

  for (const [key, value] of entries) {
    result[key] = value;
  }

  return result;
};

export const cookiesToObject = (cookies: readonly { name: string; value: string }[]) =>
  entriesToNullPrototypeObject(cookies.map(({ name, value }) => [name, value] as const));
