/** GitHub adaptörü (FR-04.4). Ağ hatası çağırana fırlatılır; çağıran iş kuyruğudur, istek değil. */
export type GithubProfile = {
  login: string; publicRepos: number; accountCreatedAt: Date | null; topLanguages: string[];
  /** Katkı takvimi ("yeşil kareler"), son bir yıl; okunamazsa null. Takipçi sayısı bilerek alınmaz. */
  contributionsLastYear: number | null; activeDaysLastYear: number | null;
};
export interface GithubClient { fetchProfile(login: string): Promise<GithubProfile> }

export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

/** https://github.com/kullanici → kullanici; geçersizse null. */
export function githubLogin(url: string | null | undefined) {
  const m = /^https:\/\/github\.com\/([^/?#]+)\/?$/.exec(url ?? "");
  return m && GITHUB_LOGIN.test(m[1]!) ? m[1]! : null;
}

/**
 * github.com/users/<ad>/contributions sayfasından toplam katkı ve aktif gün sayısı.
 * shortcut: REST API katkı takvimi vermiyor, GraphQL token ister; sayfa HTML'i okunuyor. Biçim değişirse null döner, GITHUB_TOKEN ile GraphQL'e geçilebilir.
 */
export function parseContributions(html: string): { contributionsLastYear: number; activeDaysLastYear: number } | null {
  const total = /js-contribution-activity-description[^>]*>\s*([\d.,]+)\s+contributions?/.exec(html);
  const days = [...html.matchAll(/<td[^>]*\sdata-date="\d{4}-\d{2}-\d{2}"[^>]*>/g)].map((m) => m[0]);
  if (!total || days.length === 0) return null;
  return { contributionsLastYear: Number(total[1]!.replace(/[.,]/g, "")), activeDaysLastYear: days.filter((d) => !/data-level="0"/.test(d)).length };
}

export function httpGithubClient(token = process.env.GITHUB_TOKEN): GithubClient {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "dino-jam", "X-GitHub-Api-Version": "2022-11-28" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const get = async <T>(path: string): Promise<T> => {
    const res = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    return (await res.json()) as T;
  };
  return {
    async fetchProfile(login) {
      if (!GITHUB_LOGIN.test(login)) throw new Error("Geçersiz GitHub kullanıcı adı");
      const u = await get<{ login: string; public_repos: number; created_at: string }>(`/users/${login}`);
      const repos = await get<{ language: string | null; fork: boolean }[]>(`/users/${login}/repos?per_page=100&sort=pushed`);
      const count = new Map<string, number>();
      for (const r of repos) if (r.language && !r.fork) count.set(r.language, (count.get(r.language) ?? 0) + 1);
      const topLanguages = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l]) => l);
      // Katkı takvimi alınamazsa profil yine kaydedilir; bu alanlar boş kalır
      const contrib = await fetch(`https://github.com/users/${login}/contributions`, { headers: { "User-Agent": "dino-jam" }, signal: AbortSignal.timeout(5000) })
        .then((r) => (r.ok ? r.text() : "")).then(parseContributions).catch(() => null);
      return {
        login: u.login, publicRepos: u.public_repos, accountCreatedAt: u.created_at ? new Date(u.created_at) : null, topLanguages,
        contributionsLastYear: contrib?.contributionsLastYear ?? null, activeDaysLastYear: contrib?.activeDaysLastYear ?? null,
      };
    },
  };
}
