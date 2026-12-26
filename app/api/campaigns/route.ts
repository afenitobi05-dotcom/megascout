import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { getDb, nowIso } from '@/lib/db';
import { newId } from '@/lib/crypto';
import { getCampaignRow, listCampaignSummaries } from '@/lib/campaigns';

const attachmentSchema = z.object({
  name: z.string().trim().min(1, 'Attachment name is required.').max(180),
  mimeType: z.string().trim().max(120).optional(),
  contentBase64: z.string().min(1, 'Attachment is empty.'),
});

const schema = z.object({
  id: z.string().optional().nullable(),
  name: z.string().trim().max(100, 'Campaign name is too long.').optional(),
  subject: z.string().trim().max(250, 'Subject is too long.').optional(),
  bodyHtml: z.string().max(300_000, 'Message is too long.').optional(),
  listId: z.string().nullable().optional(),
  accountIds: z.array(z.string()).max(20).optional(),
  sendingMode: z.enum(['round_robin', 'single']).optional(),
  attachments: z.array(attachmentSchema).max(5, 'You can attach up to 5 files.').optional(),
  consentConfirmed: z.boolean().optional(),
  status: z.enum(['draft']).optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ campaigns: listCampaignSummaries(user.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const db = getDb();

    let existing: ReturnType<typeof getCampaignRow> | undefined;
    if (body.id) {
      existing = getCampaignRow(user.id, body.id);
      if (!existing) throw new ApiError(404, 'Draft not found.');
      if (existing.status !== 'draft') throw new ApiError(409, 'This campaign was already sent and can no longer be edited.');
    }

    const attachments = body.attachments || [];
    let totalBytes = 0;
    for (const attachment of attachments) {
      const bytes = Buffer.from(attachment.contentBase64, 'base64').length;
      if (bytes > 5 * 1024 * 1024) throw new ApiError(400, `"${attachment.name}" is larger than 5 MB.`);
      totalBytes += bytes;
    }
    if (totalBytes > 8 * 1024 * 1024) throw new ApiError(400, 'Attachments are larger than 8 MB in total.');

    const listId = body.listId === undefined ? existing?.list_id ?? null : body.listId || null;
    if (listId && !db.prepare('SELECT id FROM recipient_lists WHERE id = ? AND user_id = ?').get(listId, user.id)) {
      throw new ApiError(400, 'The selected recipient list was not found.');
    }

    const accountIds = Array.from(new Set(body.accountIds === undefined ? JSON.parse(existing?.account_ids || '[]') : body.accountIds));
    for (const accountId of accountIds) {
      if (!db.prepare('SELECT id FROM accounts WHERE id = ? AND user_id = ?').get(accountId, user.id)) {
        throw new ApiError(400, 'One or more selected sending accounts were not found.');
      }
    }

    const subject = body.subject === undefined ? existing?.subject || '' : body.subject;
    const bodyHtml = body.bodyHtml === undefined ? existing?.body_html || '' : body.bodyHtml;
    const name =
      (body.name || '').trim() ||
      (existing?.name && existing.name !== 'Untitled campaign' ? existing.name : '') ||
      (subject ? subject.slice(0, 70) : 'Untitled campaign');
    const now = nowIso();
    const campaignId = existing?.id || newId('cmp');

    const tx = db.transaction(() => {
      if (existing) {
        db.prepare(
          `UPDATE campaigns SET name = ?, subject = ?, body_html = ?, list_id = ?, account_ids = ?, sending_mode = ?,
             consent_confirmed = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
        ).run(
          name,
          subject,
          bodyHtml,
          listId,
          JSON.stringify(accountIds),
          body.sendingMode || existing.sending_mode,
          body.consentConfirmed === undefined ? existing.consent_confirmed : Number(body.consentConfirmed),
          now,
          campaignId,
          user.id,
        );
      } else {
        db.prepare(
          `INSERT INTO campaigns (id, user_id, name, subject, body_html, status, list_id, account_ids, sending_mode,
             consent_confirmed, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)`,
        ).run(
          campaignId,
          user.id,
          name,
          subject,
          bodyHtml,
          listId,
          JSON.stringify(accountIds),
          body.sendingMode || 'round_robin',
          Number(Boolean(body.consentConfirmed)),
          now,
          now,
        );
      }

      if (body.attachments !== undefined) {
        db.prepare('DELETE FROM campaign_attachments WHERE campaign_id = ? AND user_id = ?').run(campaignId, user.id);
        const insertAttachment = db.prepare(
          `INSERT INTO campaign_attachments (id, campaign_id, user_id, name, mime_type, size, content_base64, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        );
        for (const attachment of attachments) {
          const bytes = Buffer.from(attachment.contentBase64, 'base64').length;
          insertAttachment.run(newId('att'), campaignId, user.id, attachment.name, attachment.mimeType || 'application/octet-stream', bytes, attachment.contentBase64, now);
        }
      }
    });
    tx();

    return NextResponse.json({ id: campaignId }, { status: existing ? 200 : 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid campaign details.'));
    return errorResponse(error);
  }
}
