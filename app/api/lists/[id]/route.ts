import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getDb, nowIso } from '@/lib/db';
import { newId } from '@/lib/crypto';
import { cleanRecipients } from '@/lib/recipients';

const schema = z.object({
  name: z.string().trim().min(1, 'Give this list a name.').max(80, 'List name is too long.'),
  recipients: z.array(
    z.object({
      email: z.string(),
      first_name: z.string().max(80).optional(),
      last_name: z.string().max(80).optional(),
      company: z.string().max(120).optional(),
    }),
  ).min(1, 'Add at least one valid recipient.').max(5000, 'A list can hold up to 5,000 recipients.'),
});

function getOwnedList(userId: string, id: string) {
  return getDb().prepare('SELECT id, name, created_at, updated_at FROM recipient_lists WHERE id = ? AND user_id = ?').get(id, userId) as
    | { id: string; name: string; created_at: string; updated_at: string }
    | undefined;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const list = getOwnedList(user.id, id);
    if (!list) throw new ApiError(404, 'Recipient list not found.');
    const rows = getDb()
      .prepare('SELECT id, email, first_name, last_name, company FROM recipients WHERE list_id = ? ORDER BY created_at ASC, rowid ASC')
      .all(id) as { id: string; email: string; first_name: string; last_name: string; company: string }[];
    return NextResponse.json({
      list: {
        id: list.id,
        name: list.name,
        total: rows.length,
        createdAt: list.created_at,
        updatedAt: list.updated_at,
        recipients: rows.map((row) => ({ id: row.id, email: row.email, firstName: row.first_name, lastName: row.last_name, company: row.company })),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const list = getOwnedList(user.id, id);
    if (!list) throw new ApiError(404, 'Recipient list not found.');
    const body = schema.parse(await request.json());
    const clean = cleanRecipients(body.recipients);
    if (clean.length === 0) throw new ApiError(400, 'Add at least one valid recipient.');
    const db = getDb();
    const now = nowIso();
    const tx = db.transaction(() => {
      db.prepare('UPDATE recipient_lists SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(body.name, now, id, user.id);
      db.prepare('DELETE FROM recipients WHERE list_id = ? AND user_id = ?').run(id, user.id);
      const insert = db.prepare(
        'INSERT INTO recipients (id, list_id, user_id, email, first_name, last_name, company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const person of clean) {
        insert.run(newId('rcp'), id, user.id, person.email, person.first_name || '', person.last_name || '', person.company || '', now);
      }
    });
    tx();
    return NextResponse.json({ id, total: clean.length });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid list.'));
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const list = getOwnedList(user.id, id);
    if (!list) throw new ApiError(404, 'Recipient list not found.');
    getDb().prepare('DELETE FROM recipient_lists WHERE id = ? AND user_id = ?').run(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
