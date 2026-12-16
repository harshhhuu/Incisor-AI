/** @type {import('next').NextConfig} */
const isGhPages = process.env.GITHUB_PAGES === "true";

const nextConfig = {
  transpilePackages: ["@incisor/types", "@incisor/ui"],
  ...(isGhPages
    ? {
        output: "export",
        basePath: "/Incisor-AI",
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
