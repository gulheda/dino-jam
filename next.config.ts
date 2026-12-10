import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const config: NextConfig = {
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
