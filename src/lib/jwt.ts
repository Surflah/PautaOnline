import { SignJWT, jwtVerify } from 'jose';
import type { CamaraId } from '../core/tenants';

const SECRET_KEY = new TextEncoder().encode(
  process.env.JWT_SECRET || 'camara-itapoa-pauta-online-secret-key-2026-controle-interno'
);

export const SESSION_COOKIE_NAME = 'pauta_itapoa_session';
export const PORTAL_SSO_COOKIE_NAME = 'camara_portal_sso';

export interface SessionPayload {
  usuario: string;
  role: string;
  camaraId?: CamaraId;
  readOnly?: boolean;
  iat?: number;
  exp?: number;
}

export async function createSessionToken(payload: SessionPayload): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(SECRET_KEY);
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function verifyPortalSsoToken(token: string): Promise<SessionPayload | null> {
  const s = process.env.SSO_VIEWER_SECRET || '';
  if (s.length < 32 || !token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(s));
    if (!payload.sub || !payload.username) return null;
    return {
      usuario: String(payload.username),
      role: 'VIEWER',
      camaraId: 'itapoa',
      readOnly: true,
    };
  } catch {
    return null;
  }
}
