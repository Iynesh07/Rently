import "server-only";

interface PgLikeError {
  message: string;
  code?: string;
  details?: string | null;
}

/** Unwraps a Supabase response, re-throwing errors with their Postgres code preserved. */
export function must<T>(res: { data: T; error: PgLikeError | null }): NonNullable<T> {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
  if (res.data === null || res.data === undefined) throw Object.assign(new Error("Not found"), { code: "PGRST116" });
  return res.data as NonNullable<T>;
}

export function check(res: { error: PgLikeError | null }): void {
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
}
