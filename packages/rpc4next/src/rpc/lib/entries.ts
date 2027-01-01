/** Preserve the order of repeated query or form fields, including files. */
export const collectRepeatedValues = <T extends FormDataEntryValue>(
  entries: Iterable<readonly [string, T]>,
) => {
  const params: Record<string, T | T[]> = Object.create(null);

  for (const [key, value] of entries) {
    const existing = params[key];

    if (existing === undefined) {
      params[key] = value;
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      params[key] = [existing, value];
    }
  }

  return params;
};
