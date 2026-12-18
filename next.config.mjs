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
  // Anciennes adresses encore connues de Google (Search Console, 404) → page actuelle, en 301.
  async redirects() {
    return [
      { source: "/cameras-de-chasse-connectees", destination: "/produits/camera-de-chasse-4g", permanent: true },
    ];
  },
};

export default nextConfig;
