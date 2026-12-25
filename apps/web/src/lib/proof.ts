// Public, verifiable numbers for the homepage proof strip. Cached and
// refreshed at most once a day; a failed fetch hides the number.

export async function npmMonthlyDownloads(): Promise<number | null> {
  "use cache";
  try {
    const r = await fetch("https://api.npmjs.org/downloads/point/last-month/fiscallm", { signal: AbortSignal.timeout(5_000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { downloads?: number };
    return typeof j.downloads === "number" ? j.downloads : null;
  } catch {
    return null;
  }
}
