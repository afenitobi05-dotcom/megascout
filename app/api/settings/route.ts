import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, mergeSettings, requireUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { DEFAULT_SETTINGS } from '@/lib/types';
import { logEvent } from '@/lib/log';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(80).optional(),
  signature: z.string().max(1200, 'Signature is too long.').optional(),
  notifications: z
    .object({
      replies: z.boolean().optional(),
      bounces: z.boolean().optional(),
      accountIssues: z.boolean().optional(),
      campaignUpdates: z.boolean().optional(),
      sendingErrors: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const db = getDb();
    const current = db.prepare('SELECT name, signature, settings, created_at FROM users WHERE id = ?').get(user.id) as {
      name: string;
      signature: string;
      settings: string;
      created_at: string;
    };
    const merged = mergeSettings(current.settings);
    if (body.notifications) {
      merged.notifications = { ...DEFAULT_SETTINGS.notifications, ...merged.notifications, ...body.notifications };
    }
    const name = body.name ?? current.name;
    const signature = body.signature ?? current.signature;
    db.prepare('UPDATE users SET name = ?, signature = ?, settings = ? WHERE id = ?').run(
      name,
      signature,
      JSON.stringify(merged),
      user.id,
    );
    logEvent({ userId: user.id, event: 'settings_updated', message: 'Profile or notification settings updated.' });
    return NextResponse.json({
      user: { id: user.id, name, email: user.email, signature, settings: merged, createdAt: current.created_at },
    });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid settings.'));
    return errorResponse(error);
  }
}
