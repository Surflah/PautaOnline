/**
 * Popula os vereadores oficiais da Câmara Municipal de São José dos Quatro Marcos - MT
 * (Legislatura 2025-2028 / Mesa Diretora 2025-2026) no camaraId='quatro-marcos'.
 * Uso: npx tsx scripts/seed-quatro-marcos-vereadores.ts
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const CAMARA_ID = 'quatro-marcos';

const VEREADORES_QUATRO_MARCOS: Array<{
  nome: string;
  tratamento: 'Vereador' | 'Vereadora';
  isPresidente: boolean;
}> = [
  { nome: 'Adonias Izidorio Soares', tratamento: 'Vereador', isPresidente: false },
  { nome: 'Francisco das Chagas de Sousa', tratamento: 'Vereador', isPresidente: false },
  { nome: 'Jailson de Souza Brandão', tratamento: 'Vereador', isPresidente: false },
  { nome: 'Jairo de Lima Souza', tratamento: 'Vereador', isPresidente: false },
  {
    nome: 'Luzemeire Mônica de Araújo Caldeira (Meire Braga)',
    tratamento: 'Vereadora',
    isPresidente: false,
  },
  { nome: 'Moacyr Batista Puger', tratamento: 'Vereador', isPresidente: false },
  { nome: 'Renilso da Silva Senhorinho', tratamento: 'Vereador', isPresidente: false },
  { nome: 'Sérgio Silveira Lima', tratamento: 'Vereador', isPresidente: true },
  { nome: 'Sidnei de Almeida Baratela', tratamento: 'Vereador', isPresidente: false },
  { nome: 'Silvana Cristina Cano Izidro', tratamento: 'Vereadora', isPresidente: false },
  {
    nome: 'Sirlene Silva Souza Teles (Branca)',
    tratamento: 'Vereadora',
    isPresidente: false,
  },
];

async function main() {
  const existentes = await prisma.vereador.findMany({
    where: { camaraId: CAMARA_ID },
  });

  if (existentes.length === 0) {
    for (const v of VEREADORES_QUATRO_MARCOS) {
      await prisma.vereador.create({
        data: {
          camaraId: CAMARA_ID,
          nome: v.nome,
          tratamento: v.tratamento,
          isPresidente: v.isPresidente,
          isLicenciado: false,
        },
      });
    }
    console.log(
      `✅ ${VEREADORES_QUATRO_MARCOS.length} vereadores cadastrados para São José dos Quatro Marcos (Presidente: Sérgio Silveira Lima).`
    );
  } else {
    console.log(
      `ℹ️ Câmara '${CAMARA_ID}' já possui ${existentes.length} vereadores cadastrados. Garantindo Presidente marcado...`
    );
    const pres = existentes.find((v) =>
      v.nome.toLowerCase().includes('silveira lima')
    );
    if (pres && !pres.isPresidente) {
      await prisma.$transaction([
        prisma.vereador.updateMany({
          where: { camaraId: CAMARA_ID },
          data: { isPresidente: false },
        }),
        prisma.vereador.update({
          where: { id: pres.id },
          data: { isPresidente: true, isLicenciado: false },
        }),
      ]);
      console.log(`✅ Presidente atualizado para: ${pres.nome}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
