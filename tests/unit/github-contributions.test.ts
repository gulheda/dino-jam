import { describe, expect, it } from "vitest";
import { parseContributions } from "@/server/services/github";

/** Katkı takvimi ayrıştırma: github.com/users/<ad>/contributions biçimi (sentetik örnek). */
const cell = (date: string, level: number) => `<td tabindex="0" style="width: 10px" data-date="${date}" id="d-${date}" data-level="${level}" role="gridcell" class="ContributionCalendar-day"></td>`;

describe("GitHub katkı takvimi", () => {
  it("toplam katkıyı ve aktif günleri sayar; açıklama kutusundaki örnek kareleri saymaz", () => {
    const html = `<h2 tabindex="-1" id="js-contribution-activity-description" class="f4">\n  1,234\n  contributions\n in the last year</h2>
      <table>${cell("2026-01-01", 0)}${cell("2026-01-02", 3)}${cell("2026-01-03", 1)}</table>
      <div class="legend"><div data-level="0"></div><div data-level="4"></div></div>`;
    expect(parseContributions(html)).toEqual({ contributionsLastYear: 1234, activeDaysLastYear: 2 });
  });
  it("tek katkı ve hiç katkı yok", () => {
    expect(parseContributions(`<h2 id="js-contribution-activity-description">1 contribution</h2>${cell("2026-02-01", 1)}`)).toEqual({ contributionsLastYear: 1, activeDaysLastYear: 1 });
    expect(parseContributions(`<h2 id="js-contribution-activity-description">0 contributions</h2>${cell("2026-02-01", 0)}`)).toEqual({ contributionsLastYear: 0, activeDaysLastYear: 0 });
  });
  it("biçim değişmişse null döner (profil yine kaydedilir)", () => {
    expect(parseContributions("<html>beklenmeyen sayfa</html>")).toBeNull();
  });
});

import { githubPoints } from "@/server/services/review";

describe("githubPoints", () => {
  it("katkı %70, repo %30 ağırlıkla; tavanlar 300 katkı ve 10 repo", () => {
    expect(githubPoints(null, 10)).toBe(0);
    expect(githubPoints({ publicRepos: 20, contributionsLastYear: 900 }, 10)).toBe(10);
    expect(githubPoints({ publicRepos: 5, contributionsLastYear: 150 }, 10)).toBe(5); // 3,5 + 1,5
    expect(githubPoints({ publicRepos: 8, contributionsLastYear: null }, 10)).toBe(2.4);
    expect(githubPoints({ publicRepos: 20, contributionsLastYear: 900 }, 0)).toBe(0);
  });
});
