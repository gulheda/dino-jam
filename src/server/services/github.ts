/** GitHub adaptörü (FR-04.4). Ağ hatası çağırana fırlatılır; çağıran iş kuyruğudur, istek değil. */
export type GithubProfile = { login: string; publicRepos: number; followers: number; accountCreatedAt: Date | null; topLanguages: string[] };
export interface GithubClient { fetchProfile(login: string): Promise<GithubProfile> }

export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

/** https://github.com/kullanici → kullanici; geçersizse null. */
export function githubLogin(url: string | null | undefined) {
  const m = /^https:\/\/github\.com\/([^/?#]+)\/?$/.exec(url ?? "");
  return m && GITHUB_LOGIN.test(m[1]!) ? m[1]! : null;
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
      const u = await get<{ login: string; public_repos: number; followers: number; created_at: string }>(`/users/${login}`);
      const repos = await get<{ language: string | null; fork: boolean }[]>(`/users/${login}/repos?per_page=100&sort=pushed`);
      const count = new Map<string, number>();
      for (const r of repos) if (r.language && !r.fork) count.set(r.language, (count.get(r.language) ?? 0) + 1);
      const topLanguages = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l]) => l);
      return { login: u.login, publicRepos: u.public_repos, followers: u.followers, accountCreatedAt: u.created_at ? new Date(u.created_at) : null, topLanguages };
    },
  };
}
