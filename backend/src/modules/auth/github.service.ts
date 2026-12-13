import { config } from '../../config/env';
import { AppError, badRequest, conflict, notFound } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { normalizeEmail } from './auth.service';

const PROVIDER = 'github';

interface GithubProfile {
  id: string;
  login: string;
  name: string;
  email: string | null;
}

export const callbackUrl = () => `${config.publicUrl}/api/auth/github/callback`;

export function authorizeUrl(state: string) {
  const params = new URLSearchParams({
    client_id: config.github.clientId,
    redirect_uri: callbackUrl(),
    scope: 'read:user user:email',
    state,
    allow_signup: 'true',
  });
  return `https://github.com/login/oauth/authorize?${params}`;
}

async function githubFetch<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { Accept: 'application/json', 'User-Agent': 'SUPCloud', ...init.headers },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new AppError(502, 'OAUTH_PROVIDER_ERROR', `GitHub answered ${res.status}`);
  return (await res.json()) as T;
}

/** Exchanges the authorization code and reads the GitHub profile. */
export async function fetchProfile(code: string): Promise<GithubProfile> {
  const token = await githubFetch<{ access_token?: string; error?: string }>(
    'https://github.com/login/oauth/access_token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: config.github.clientId,
        client_secret: config.github.clientSecret,
        code,
        redirect_uri: callbackUrl(),
      }),
    },
  );
  if (!token.access_token) throw badRequest(token.error ?? 'OAuth code exchange failed', 'OAUTH_FAILED');

  const auth = { Authorization: `Bearer ${token.access_token}` };
  const [user, emails] = await Promise.all([
    githubFetch<{ id: number; login: string; name: string | null; email: string | null }>(
      'https://api.github.com/user',
      { headers: auth },
    ),
    // A GitHub App without the "Email addresses" permission cannot read this
    // list: fall back to the public email of the profile.
    githubFetch<{ email: string; primary: boolean; verified: boolean }[]>(
      'https://api.github.com/user/emails',
      { headers: auth },
    ).catch(() => []),
  ]);
  const primary = emails.find((e) => e.primary && e.verified) ?? emails.find((e) => e.verified);
  const email = primary?.email ?? user.email;
  return {
    id: String(user.id),
    login: user.login,
    name: user.name || user.login,
    email: email ? normalizeEmail(email) : null,
  };
}

/**
 * Signs in with a GitHub profile: returns the user the GitHub account is
 * linked to, or creates a new user without a password.
 *
 * An existing SUPCloud account with the same email is never linked
 * automatically: emails are not verified at registration, so anyone could
 * have created that account. Its owner signs in with their password and
 * links GitHub from the Settings page instead.
 */
export async function loginWithGithub(profile: GithubProfile) {
  const account = await prisma.oAuthAccount.findUnique({
    where: { provider_providerUserId: { provider: PROVIDER, providerUserId: profile.id } },
    include: { user: true },
  });
  if (account) return account.user;

  if (!profile.email) {
    throw badRequest('Your GitHub account has no verified email address', 'OAUTH_NO_EMAIL');
  }

  const existing = await prisma.user.findUnique({ where: { email: profile.email }, select: { id: true } });
  if (existing) {
    throw conflict('An account already uses this email address; sign in and link GitHub from Settings', 'OAUTH_EMAIL_IN_USE');
  }

  return prisma.user.create({
    data: {
      email: profile.email,
      name: profile.name,
      quotaBytes: config.quotaBytes,
      oauthAccounts: {
        create: { provider: PROVIDER, providerUserId: profile.id, login: profile.login },
      },
    },
  });
}

/** Links a GitHub account to the signed-in user (from the Settings page). */
export async function linkGithub(userId: string, profile: GithubProfile) {
  const owner = await prisma.oAuthAccount.findUnique({
    where: { provider_providerUserId: { provider: PROVIDER, providerUserId: profile.id } },
  });
  if (owner && owner.userId !== userId) {
    throw conflict('This GitHub account is linked to another user', 'OAUTH_ALREADY_LINKED');
  }
  await prisma.oAuthAccount.upsert({
    where: { userId_provider: { userId, provider: PROVIDER } },
    update: { providerUserId: profile.id, login: profile.login },
    create: { userId, provider: PROVIDER, providerUserId: profile.id, login: profile.login },
  });
}

export async function unlinkGithub(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { oauthAccounts: true },
  });
  if (!user) throw notFound('User not found');
  if (!user.oauthAccounts.some((a) => a.provider === PROVIDER)) {
    throw notFound('No GitHub account is linked');
  }
  if (!user.passwordHash) {
    throw badRequest('Set a password before removing your only sign-in method', 'LAST_LOGIN_METHOD');
  }
  await prisma.oAuthAccount.delete({ where: { userId_provider: { userId, provider: PROVIDER } } });
}
