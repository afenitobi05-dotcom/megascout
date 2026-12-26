import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { buildAuthUrl, type OAuthProvider } from '@/lib/oauth';

export async function GET(request: Request, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  const base = new URL(request.url).origin;
  if (provider !== 'gmail' && provider !== 'outlook') {
    return NextResponse.redirect(`${base}/accounts?error=${encodeURIComponent('Unsupported email provider.')}`);
  }
  try {
    const user = await requireUser();
    const reconnect = new URL(request.url).searchParams.get('reconnect') === '1';
    return NextResponse.redirect(buildAuthUrl(provider as OAuthProvider, user.id, reconnect));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start sign-in.';
    return NextResponse.redirect(`${base}/accounts?error=${encodeURIComponent(message)}`);
  }
}
