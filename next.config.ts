import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // HTTPS canlı ortamda tarayıcı bundan sonra yalnızca HTTPS kullanır (NFR-OPS.2); http'de tarayıcılar yok sayar.
  ...((process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || "").startsWith("https://") ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const config: NextConfig = {
  poweredByHeader: false,
  // Oyun paketi ≤ 50 MB + form alanları; asıl sınırlar servis katmanında (validatePdf, parseGamePackage).
  experimental: { serverActions: { bodySizeLimit: "52mb" } },
  serverExternalPackages: ["@electric-sql/pglite", "@node-rs/argon2"],
  async headers() {
    // /oyna/* oyun dosyalarıdır: çerçevelenmeleri gerekir; kendi CSP'lerini (sandbox + frame-ancestors) route verir.
    return [
      { source: "/((?!oyna/).*)", headers: securityHeaders },
      { source: "/oyna/:path*", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
    ];
  },
};

export default config;
