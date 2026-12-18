import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['three'],
  serverExternalPackages: [
    'fastify',
    '@fastify/cookie',
    '@fastify/cors',
    '@fastify/rate-limit',
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

