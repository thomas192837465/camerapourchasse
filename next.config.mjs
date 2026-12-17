/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Images redimensionnées par Cloudinary, pas par Vercel (quota gratuit dépassé) : voir lib/imageLoader.js.
    loader: "custom",
    loaderFile: "./lib/imageLoader.js",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
};

export default nextConfig;
