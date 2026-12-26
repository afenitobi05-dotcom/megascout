import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getDb, nowIso } from '@/lib/db';
import { newId } from '@/lib/crypto';
import { cleanRecipients, listSummaries } from '@/lib/recipients';

const recipientSchema = z.object({
  email: z.string(),
  first_name: z.string().max(80).optional(),
  last_name: z.string().max(80).optional(),
  company: z.string().max(120).optional(),
});

const schema = z.object({
  name: z.string().trim().min(1, 'Give this list a name.').max(80, 'List name is too long.'),
  recipients: z.array(recipientSchema).min(1, 'Add at least one valid recipient.').max(5000, 'A list can hold up to 5,000 recipients.'),
});

export async function GET() {
  try {
    const user = await requireUser();
    const rows = listSummaries(user.id);
    return NextResponse.json({
      lists: rows.map((row) => ({ id: row.id, name: row.name, total: row.total, createdAt: row.created_at, updatedAt: row.updated_at })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const clean = cleanRecipients(body.recipients);
    if (clean.length === 0) throw new ApiError(400, 'Add at least one valid recipient.');
    const db = getDb();
    const id = newId('lst');
    const now = nowIso();
    const tx = db.transaction(() => {
      db.prepare('INSERT INTO recipient_lists (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
        id,
        user.id,
        body.name,
        now,
        now,
      );
      const insert = db.prepare(
        'INSERT INTO recipients (id, list_id, user_id, email, first_name, last_name, company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const person of clean) {
        insert.run(newId('rcp'), id, user.id, person.email, person.first_name || '', person.last_name || '', person.company || '', now);
      }
    });
    tx();
    return NextResponse.json({ id, total: clean.length }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid list.'));
    return errorResponse(error);
  }
}
