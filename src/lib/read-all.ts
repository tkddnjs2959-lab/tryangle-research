type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** Supabase는 한 번에 1,000행까지만 돌려준다. 정렬된 조회를 끝까지 나눠 읽는다. */
export async function readAll<T>(load: (from: number, to: number) => Page<T>): Promise<{ data: T[]; error: unknown }> {
  const data: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = await load(from, from + 999);
    if (page.error) return { data, error: page.error };
    data.push(...(page.data ?? []));
    if ((page.data ?? []).length < 1000) return { data, error: null };
  }
}
