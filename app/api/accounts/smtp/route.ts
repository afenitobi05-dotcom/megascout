import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { createSmtpAccount } from '@/lib/accounts';
import { wakeWorker } from '@/lib/worker';
import { logEvent } from '@/lib/log';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  displayName: z.string().trim().max(80).optional(),
  host: z.string().trim().min(1, 'Enter the SMTP host.').max(255),
  port: z.coerce.number().int().min(1).max(65535),
  secure: z.boolean().optional(),
  user: z.string().trim().min(1, 'Enter the SMTP username.').max(255),
  pass: z.string().min(1, 'Enter the SMTP app password.').max(500),
  imapHost: z.string().trim().max(255).optional(),
  imapPort: z.coerce.number().int().min(1).max(65535).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const account = createSmtpAccount(user.id, {
      email: body.email,
      displayName: body.displayName,
      host: body.host,
      port: body.port,
      secure: Boolean(body.secure),
      user: body.user,
      pass: body.pass,
      imapHost: body.imapHost || '',
      imapPort: body.imapPort || 993,
    });
    wakeWorker();
    logEvent({ userId: user.id, event: 'account_connected', message: `SMTP/IMAP account ${account.email} connected.`, meta: { accountId: account.id } });
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid details.'));
    return errorResponse(error);
  }
}
