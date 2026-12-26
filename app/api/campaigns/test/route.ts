import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { sendTestEmail } from '@/lib/campaigns';

const schema = z.object({
  accountId: z.string().min(1, 'Select a sending account.'),
  toEmail: z.string().trim().email('Enter a valid test email address.'),
  subject: z.string().trim().min(1, 'Add a subject before sending a test.'),
  bodyHtml: z.string().min(1, 'Write a message before sending a test.').max(300_000),
  listId: z.string().nullable().optional(),
  attachments: z
    .array(z.object({ name: z.string().max(180), mimeType: z.string().max(120).optional(), contentBase64: z.string() }))
    .max(5)
    .optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const result = await sendTestEmail(user, {
      accountId: body.accountId,
      toEmail: body.toEmail,
      subject: body.subject,
      bodyHtml: body.bodyHtml,
      listId: body.listId,
      attachments: (body.attachments || []).map((a) => ({
        name: a.name,
        mimeType: a.mimeType || 'application/octet-stream',
        contentBase64: a.contentBase64,
      })),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid test email details.'));
    return errorResponse(error);
  }
}
