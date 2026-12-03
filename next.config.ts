import type { NextConfig } from "next";

<<<<<<< HEAD
function getApiBaseUrl() {
  const value = process.env.API_BASE_URL?.trim();
  if (!value) return undefined;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("API_BASE_URL must be an absolute HTTP or HTTPS origin.");
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error("API_BASE_URL must be an HTTP or HTTPS origin without a path or credentials.");
  }

  return url.origin;
}

const apiBaseUrl = getApiBaseUrl();

const nextConfig: NextConfig = {
  async rewrites() {
    if (!apiBaseUrl) return [];

    return {
      beforeFiles: [
        {
          source: "/api/:path((?!auth/logout(?:/|$)).*)",
          destination: `${apiBaseUrl}/api/:path*`,
        },
      ],
    };
  },
=======
const nextConfig: NextConfig = {
  /* config options here */
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
