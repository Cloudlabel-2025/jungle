import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

const config = {
  experimental: { cpus: 1, agentUpgrade: "security" },
  // Preserve the internal origin for rewrites; redirects explicitly use Host.
  skipProxyUrlNormalize: true,
  serverExternalPackages: ["mongoose", "quickjs-emscripten"],
  outputFileTracingIncludes: {
    // Shared server modules also load the practice checker for snapshots/pages.
    "/*": ["./node_modules/@jitl/quickjs-wasmfile-release-sync/dist/*.wasm"],
    "/api/academy": ["./node_modules/@fontsource/rajdhani/files/*-400-normal.woff"],
    "/api/pilot": ["./node_modules/@fontsource/rajdhani/files/*-400-normal.woff"],
    "/api/\\[...path\\]": ["./node_modules/@fontsource/rajdhani/files/*-400-normal.woff"],
  },
  poweredByHeader: false,
  async headers() {
    return [
      ...["/c/:college/gamer/ide","/c/:college/code-studio"].map(source=>({source,headers:[{key:"Cross-Origin-Embedder-Policy",value:"credentialless"},{key:"Cross-Origin-Opener-Policy",value:"same-origin"}]})),
      {source:"/models/:path*",headers:[{key:"Cache-Control",value:"public, max-age=86400"}]},
      {
        source: "/code-studio",
        headers: [
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/gamer/ide",
        headers: [
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=()",
          },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
export default function nextConfig(phase) {
  // Next owns and may clear distDir. Never nest a running preview inside a
  // build's output directory, or building can remove its CSS and JS assets.
  const verification = process.env.CODEWILD_BUILD_CHECK === "1";
  const development = phase === PHASE_DEVELOPMENT_SERVER;
  const distDir = development
    ? verification ? ".next-preview" : ".next-dev"
    : verification ? ".next-check" : ".next";
  return { ...config, distDir };
}
