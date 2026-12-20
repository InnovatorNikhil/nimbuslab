/**
 * Idempotent CLI seed script for NimbusLab.
 * Usage: npm run seed
 *
 * Reads ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD strictly from environment variables.
 * Never hardcodes administrator credentials.
 */
import 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

// Lightweight .env.local loader for CLI convenience without extra dependencies
function loadEnvFile(fileName: string): void {
  const fullPath = path.resolve(process.cwd(), fileName);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

import { SYSTEM_CONFIG } from '../src/config/systemConfig';
import { ensureDefaultsSeeded } from '../src/lib/seedDefaults';
import { UserModel } from '../src/models/User';
import { HostModel } from '../src/models/Host';
import { OSImageModel } from '../src/models/OSImage';

async function main(): Promise<void> {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is missing. Copy .env.example to .env.local and configure it.');
  }

  console.log('[seed] Connecting to MongoDB and ensuring infrastructure defaults...');
  await ensureDefaultsSeeded();

  const hostCount = await HostModel.countDocuments();
  const imageCount = await OSImageModel.countDocuments();
  console.log(`[seed] Hosts present: ${hostCount} | OS Images present: ${imageCount}`);

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'NimbusLab Administrator';

  if (adminEmail && adminPassword) {
    if (adminPassword.length < SYSTEM_CONFIG.auth.minPasswordLength) {
      throw new Error(
        `ADMIN_PASSWORD must be at least ${SYSTEM_CONFIG.auth.minPasswordLength} characters.`
      );
    }

    const existing = await UserModel.findOne({ email: adminEmail });
    if (existing) {
      console.log(`[seed] Admin account already exists (${adminEmail}). Skipping creation.`);
    } else {
      const passwordHash = await bcrypt.hash(adminPassword, SYSTEM_CONFIG.auth.bcryptSaltRounds);
      await UserModel.create({
        name: adminName,
        email: adminEmail,
        passwordHash,
        role: 'ADMIN',
        isActive: true,
      });
      console.log(`[seed] Created initial ADMIN account: ${adminEmail}`);
    }
  } else {
    console.warn(
      '[seed] ADMIN_EMAIL or ADMIN_PASSWORD not set. Skipping admin account creation.'
    );
  }

  await mongoose.disconnect();
  console.log('[seed] Complete.');
}

main().catch(async (err) => {
  console.error('[seed] Failed:', err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
