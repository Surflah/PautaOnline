import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createSessionToken, SESSION_COOKIE_NAME, registrarAuditoria } from '@/lib/auth';
import { gerarHashSenha, verificarSenha } from '@/lib/senha';
import { CAMARA_COOKIE_UI, CamaraId, normalizarCamaraId } from '@/core/tenants';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const usuarioInput = String(body.usuario || '').trim();
    const senhaInput = String(body.senha || '').trim();

    if (!usuarioInput || !senhaInput) {
      return NextResponse.json(
        { error: 'Usuário ou senha incorretos.' },
        { status: 401 }
      );
    }

    let camaraId: CamaraId = 'itapoa';
    let role = 'ADMIN';

    // 1. Verifica primeiro na tabela isolada de usuários (multi-câmara)
    const dbUser = await prisma.usuario.findUnique({
      where: { usuario: usuarioInput },
    });

    if (dbUser) {
      const userCamara = normalizarCamaraId(dbUser.camaraId);
      if (!dbUser.ativo || !verificarSenha(senhaInput, dbUser.senhaHash)) {
        await registrarAuditoria({
          usuario: usuarioInput,
          camaraId: userCamara,
          acao: 'LOGIN_FALHOU',
          entidade: 'Autenticacao',
          detalhes: 'Tentativa de login com credenciais inválidas ou conta inativa',
        }).catch(() => {});
        return NextResponse.json(
          { error: 'Usuário ou senha incorretos.' },
          { status: 401 }
        );
      }
      camaraId = userCamara;
      role = dbUser.role || 'ADMIN';
    } else {
      // 2. Fallback compatível para o administrador principal de Itapoá em Configuracao
      const [cfgUser, cfgPass] = await Promise.all([
        prisma.configuracao.findUnique({ where: { chave: 'usuario_admin' } }),
        prisma.configuracao.findUnique({ where: { chave: 'senha_admin' } }),
      ]);

      const expectedUser = cfgUser?.valor || '';
      const storedPass = cfgPass?.valor || '';

      if (!expectedUser || !storedPass || usuarioInput !== expectedUser || !verificarSenha(senhaInput, storedPass)) {
        await registrarAuditoria({
          usuario: usuarioInput || '(vazio)',
          camaraId: 'itapoa',
          acao: 'LOGIN_FALHOU',
          entidade: 'Autenticacao',
          detalhes: 'Tentativa de login com credenciais inválidas',
        }).catch(() => {});
        return NextResponse.json(
          { error: 'Usuário ou senha incorretos.' },
          { status: 401 }
        );
      }

      if (!storedPass.startsWith('scrypt$')) {
        await prisma.configuracao.update({
          where: { chave: 'senha_admin' },
          data: { valor: gerarHashSenha(senhaInput) },
        });
      }
      camaraId = 'itapoa';
      role = 'ADMIN';
    }

    const token = await createSessionToken({
      usuario: usuarioInput,
      role,
      camaraId,
    });

    await registrarAuditoria({
      usuario: usuarioInput,
      camaraId,
      acao: 'LOGIN',
      entidade: 'Autenticacao',
      detalhes: `Login realizado com sucesso (${camaraId})`,
    });

    const isSecure = req.headers.get('x-forwarded-proto') === 'https';
    const maxAge = 60 * 60 * 24 * 30; // 30 dias

    const res = NextResponse.json({ ok: true, usuario: usuarioInput, camaraId });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      maxAge,
    });
    res.cookies.set(CAMARA_COOKIE_UI, camaraId, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      maxAge,
    });
    return res;
  } catch (err) {
    console.error('Erro no login:', err);
    return NextResponse.json({ error: 'Erro interno no servidor.' }, { status: 500 });
  }
}
