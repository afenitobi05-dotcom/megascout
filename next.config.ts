import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3', 'imapflow', 'mailparser', 'nodemailer'],
  devIndicators: false,
};

export default nextConfig;
