type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

// PostgREST caps each response, so read until a page comes back short.
export async function loadPages<T>(load: (from: number, to: number) => Page<T>, message: string): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await load(offset, offset + 499);
    if (error || !data) throw new Error(message);
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}
