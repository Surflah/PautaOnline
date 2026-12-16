import { NextRequest, NextResponse } from 'next/server';
import {
  verifySessionToken,
  verifyPortalSsoToken,
  PORTAL_SSO_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from './lib/jwt';
import { CAMARA_COOKIE_UI, getTenantBranding, normalizarCamaraId } from './core/tenants';

const PUBLIC_PATHS = [
  '/login',
  '/api/auth/login',
  '/api/auth/logout',
  '/logo.png',
  '/logo-quatro-marcos.png',
  '/brasao-quatro-marcos.png',
  '/manifest.json',
  '/favicon.ico',
];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/uploads') ||
    pathname.startsWith('/api/arquivos') ||
    pathname.endsWith('/telao-leitura') ||
    pathname.startsWith('/eleicao-mesa/telao') ||
    (pathname.endsWith('/leitura-sync') && req.method === 'GET') ||
    (pathname === '/api/eleicao-mesa/telao' && req.method === 'GET') ||
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  let session = token ? await verifySessionToken(token) : null;
  let isPortalViewer = false;

  if (!session) {
    const ssoToken = req.cookies.get(PORTAL_SSO_COOKIE_NAME)?.value;
    session = ssoToken ? await verifyPortalSsoToken(ssoToken) : null;
    isPortalViewer = Boolean(session);
  }

  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
    }
    const loginUrl = new URL('/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  if (
    isPortalViewer &&
    !pathname.startsWith('/api/auth/') &&
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    req.method !== 'OPTIONS'
  ) {
    return NextResponse.json(
      {
        error:
          'Acesso em modo somente visualização (Portal Central). Alterações desabilitadas.',
      },
      { status: 403 }
    );
  }

  const camaraId = normalizarCamaraId(session.camaraId);
  const branding = getTenantBranding(camaraId);

  if (
    !branding.temSapl &&
    (pathname.startsWith('/sessoes/montar-sapl') || pathname.startsWith('/api/sapl'))
  ) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Integração SAPL não habilitada para este acesso.' },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL('/sessoes', req.url));
  }

  if (
    !branding.temEleicaoMesa &&
    (pathname.startsWith('/eleicao-mesa') || pathname.startsWith('/api/eleicao-mesa'))
  ) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: 'Painel não habilitado para este acesso.' },
        { status: 403 }
      );
    }
    return NextResponse.redirect(new URL('/', req.url));
  }

  const res = NextResponse.next();
  if (req.cookies.get(CAMARA_COOKIE_UI)?.value !== camaraId) {
    res.cookies.set(CAMARA_COOKIE_UI, camaraId, {
      httpOnly: false,
      sameSite: 'lax',
      secure: req.headers.get('x-forwarded-proto') === 'https',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
