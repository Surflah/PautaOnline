/**
 * Cria ou atualiza um usuário isolado por Câmara (hash scrypt).
 * Uso:
 *   TENANT_USER='quatromarcos' TENANT_PASSWORD='...' TENANT_CAMARA='quatro-marcos' npm run tenant:usuario
 */
import { PrismaClient } from '@prisma/client';
import { gerarHashSenha } from '../src/lib/senha';
import { normalizarCamaraId } from '../src/core/tenants';

const prisma = new PrismaClient();

async function main() {
  const usuario = String(process.env.TENANT_USER || '').trim();
  const senha = String(process.env.TENANT_PASSWORD || '').trim();
  const camaraRaw = String(process.env.TENANT_CAMARA || '').trim();
  const role = String(process.env.TENANT_ROLE || 'ADMIN').trim();

  if (!usuario || !senha || !camaraRaw) {
    console.error('❌ Informe TENANT_USER, TENANT_PASSWORD e TENANT_CAMARA no ambiente.');
    process.exit(1);
  }

  const camaraId = normalizarCamaraId(camaraRaw);
  const senhaHash = gerarHashSenha(senha);

  const salvo = await prisma.usuario.upsert({
    where: { usuario },
    update: { senhaHash, camaraId, role, ativo: true },
    create: { usuario, senhaHash, camaraId, role, ativo: true },
  });

  await prisma.auditLog.create({
    data: {
      camaraId,
      usuario: 'sistema',
      acao: 'CONFIGURAR_USUARIO_ISOLADO',
      entidade: 'Usuario',
      entidadeId: String(salvo.id),
      detalhes: `Usuário isolado '${usuario}' configurado para camaraId='${camaraId}'`,
    },
  });

  console.log(`✅ Usuário '${usuario}' configurado com isolamento total (camaraId='${camaraId}').`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
