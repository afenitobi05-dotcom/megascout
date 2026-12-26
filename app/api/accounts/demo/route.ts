import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, errorResponse, requireUser } from '@/lib/auth';
import { createDemoAccount } from '@/lib/accounts';
import { logEvent } from '@/lib/log';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address for the demo inbox.'),
  displayName: z.string().trim().max(80).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = schema.parse(await request.json());
    const account = createDemoAccount(user.id, { email: body.email, displayName: body.displayName });
    logEvent({ userId: user.id, event: 'account_connected', message: `Demo inbox ${account.email} connected.`, meta: { accountId: account.id } });
    return NextResponse.json({ account }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return errorResponse(new ApiError(400, error.issues[0]?.message || 'Invalid details.'));
    return errorResponse(error);
  }
}
