// Popula o sistema com dados de exemplo usando a própria API (estoque e histórico ficam coerentes).
// Uso: BASE_URL=https://seu-app.vercel.app ADMIN_EMAIL=admin@epi.local ADMIN_SENHA=... node scripts/seed.js
const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const AUTH = 'Basic ' + Buffer.from(`${process.env.ADMIN_EMAIL || 'admin@epi.local'}:${process.env.ADMIN_SENHA || 'admin123'}`).toString('base64');

async function api(method, path, body) {
  const r = await fetch(BASE + path, {
    method, headers: { 'Content-Type': 'application/json', Authorization: AUTH },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t}`);
  return t ? JSON.parse(t) : null;
}
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

const USUARIOS = [
  { nome: 'Carla Menezes', email: 'carla.menezes@epi.local', senha: 'gestor123', perfil: 'GESTOR' },
  { nome: 'Rafael Souza', email: 'rafael.souza@epi.local', senha: 'gestor123', perfil: 'GESTOR' },
  { nome: 'Juliana Prado', email: 'juliana.prado@epi.local', senha: 'consulta123', perfil: 'CONSULTA' },
];

const COLABORADORES = [
  ['João Pedro Almeida', '101.234.567-01', 'M-1001', 'Operador de máquinas', 'Produção', '(47) 99811-2201', -820],
  ['Maria Eduarda Lima', '102.345.678-02', 'M-1002', 'Soldadora', 'Manutenção', '(47) 99811-2202', -640],
  ['Carlos Henrique Rocha', '103.456.789-03', 'M-1003', 'Eletricista', 'Manutenção', '(47) 99811-2203', -1500],
  ['Ana Beatriz Costa', '104.567.890-04', 'M-1004', 'Técnica de segurança', 'SESMT', '(47) 99811-2204', -400],
  ['Lucas Fernandes', '105.678.901-05', 'M-1005', 'Auxiliar de produção', 'Produção', '(47) 99811-2205', -120],
  ['Fernanda Ribeiro', '106.789.012-06', 'M-1006', 'Operadora de empilhadeira', 'Logística', '(47) 99811-2206', -300],
  ['Bruno Martins', '107.890.123-07', 'M-1007', 'Pintor industrial', 'Acabamento', '(47) 99811-2207', -950],
  ['Patrícia Gomes', '108.901.234-08', 'M-1008', 'Almoxarife', 'Almoxarifado', '(47) 99811-2208', -2100],
  ['Diego Carvalho', '109.012.345-09', 'M-1009', 'Mecânico', 'Manutenção', '(47) 99811-2209', -700],
  ['Camila Nogueira', '110.123.456-10', 'M-1010', 'Auxiliar de limpeza', 'Serviços gerais', '(47) 99811-2210', -60],
  ['Thiago Barbosa', '111.234.567-11', 'M-1011', 'Operador de prensa', 'Produção', '(47) 99811-2211', -1100],
  ['Rodrigo Pires', '112.345.678-12', 'M-1012', 'Montador', 'Produção', '(47) 99811-2212', -1800, false],
];

// [codigo, nome, categoria, fabricante, CA, validadeCa(dias), estoqueMin, reutilizavel, entrada, descricao]
const EPIS = [
  ['EPI-001', 'Capacete de segurança classe B', 'Proteção da cabeça', 'MSA', '31469', 900, 5, true, 30, 'Capacete com suspensão e jugular'],
  ['EPI-002', 'Óculos de proteção incolor', 'Proteção dos olhos', '3M', '10346', 700, 10, true, 50, 'Lente antiembaçante'],
  ['EPI-003', 'Protetor auricular tipo plug', 'Proteção auditiva', '3M', '5745', 600, 50, false, 300, 'Par descartável de espuma'],
  ['EPI-004', 'Abafador de ruído tipo concha', 'Proteção auditiva', '3M', '14235', 25, 3, true, 12, 'Atenuação 21 dB'],
  ['EPI-005', 'Luva de vaqueta', 'Proteção das mãos', 'Volk', '20123', 500, 20, true, 80, 'Luva de couro para uso geral'],
  ['EPI-006', 'Luva nitrílica descartável', 'Proteção das mãos', 'Supermax', '41213', 400, 100, false, 400, 'Caixa com pares avulsos'],
  ['EPI-007', 'Botina de segurança com bico composite', 'Proteção dos pés', 'Marluvas', '42785', 800, 6, true, 24, 'Solado bidensidade'],
  ['EPI-008', 'Respirador PFF2 sem válvula', 'Proteção respiratória', '3M', '30592', 350, 40, false, 200, 'Respirador descartável'],
  ['EPI-009', 'Cinto de segurança tipo paraquedista', 'Proteção contra quedas', 'Mult', '35529', 1000, 2, true, 6, 'Com talabarte duplo'],
  ['EPI-010', 'Avental de raspa', 'Proteção do tronco', 'Kalipso', '11280', 650, 4, true, 3, 'Para solda e esmerilhamento'],
  ['EPI-011', 'Protetor facial de policarbonato', 'Proteção da face', 'Kalipso', '23156', -10, 2, true, 5, 'Visor incolor 8"'],
  ['EPI-012', 'Creme de proteção grupo 2', 'Proteção da pele', 'Nutriex', '11009', 300, 10, false, 40, 'Bisnaga 200 g'],
];

async function main() {
  console.log('Enviando para', BASE);
  for (const u of USUARIOS) await api('POST', '/api/usuarios', { ...u, ativo: true });

  const col = {};
  for (const [nome, cpf, matricula, cargo, setor, telefone, adm, ativo = true] of COLABORADORES) {
    const c = await api('POST', '/api/colaboradores', { nome, cpf, matricula, cargo, setor, telefone, dataAdmissao: dia(adm), ativo: true });
    col[matricula] = c.id;
    if (!ativo) col['inativar:' + matricula] = c.id;
  }

  const epi = {};
  for (const [codigo, nome, categoria, fabricante, numeroCa, vca, estoqueMinimo, reutilizavel, entrada, descricao] of EPIS) {
    // CA vencido é criado com validade futura e ajustado depois das entregas
    const e = await api('POST', '/api/epis', { codigo, nome, categoria, fabricante, numeroCa, validadeCa: dia(vca > 0 ? vca : 30), estoqueMinimo, reutilizavel, descricao, ativo: true });
    epi[codigo] = e;
    await api('POST', '/api/estoque/entrada', { idEpi: e.id, quantidade: entrada, observacao: 'Carga inicial - NF ' + (4500 + e.id) });
  }
  const id = c => epi[c].id;

  // [matricula, dias atrás, previsão de devolução (dias a partir de hoje) ou null, itens]
  const ENTREGAS = [
    ['M-1001', -90, null, [['EPI-001', 1], ['EPI-005', 2], ['EPI-007', 1], ['EPI-003', 10]]],
    ['M-1002', -85, null, [['EPI-010', 1], ['EPI-011', 1], ['EPI-005', 2], ['EPI-008', 5]]],
    ['M-1003', -80, -5, [['EPI-001', 1], ['EPI-009', 1], ['EPI-002', 1]]],
    ['M-1004', -60, null, [['EPI-002', 1], ['EPI-004', 1]]],
    ['M-1005', -45, null, [['EPI-001', 1], ['EPI-007', 1], ['EPI-005', 2], ['EPI-003', 20]]],
    ['M-1006', -40, 20, [['EPI-007', 1], ['EPI-002', 1], ['EPI-004', 1]]],
    ['M-1007', -30, null, [['EPI-008', 10], ['EPI-002', 1], ['EPI-006', 30], ['EPI-012', 2]]],
    ['M-1009', -25, -2, [['EPI-005', 2], ['EPI-002', 1], ['EPI-010', 1]]],
    ['M-1010', -20, null, [['EPI-006', 50], ['EPI-007', 1]]],
    ['M-1011', -15, null, [['EPI-004', 1], ['EPI-001', 1], ['EPI-005', 2]]],
    ['M-1003', -10, 15, [['EPI-009', 1], ['EPI-005', 2]]],
    ['M-1001', -5, null, [['EPI-003', 10], ['EPI-008', 5]]],
    ['M-1008', -2, null, [['EPI-006', 20], ['EPI-012', 1]]],
    ['M-1002', -1, 30, [['EPI-011', 1], ['EPI-008', 5], ['EPI-005', 1]]],
  ];
  const entregas = [];
  for (const [mat, d, prev, itens] of ENTREGAS) {
    entregas.push(await api('POST', '/api/entregas', {
      idColaborador: col[mat], dataEntrega: dia(d), dataPrevistaDevolucao: prev == null ? null : dia(prev),
      observacao: null, itens: itens.map(([c, q]) => ({ idEpi: id(c), quantidade: q })),
    }));
  }
  const item = (n, c) => entregas[n].itens.find(i => i.epi.id === id(c)).id;

  // Devoluções (só reutilizáveis)
  const DEV = [
    [0, 'EPI-005', 2, -30, 'Bom', 'Troca por desgaste normal'],
    [2, 'EPI-009', 1, -6, 'Bom', null],
    [2, 'EPI-002', 1, -6, 'Danificado', 'Lente riscada'],
    [3, 'EPI-004', 1, -20, 'Bom', null],
    [4, 'EPI-005', 1, -10, 'Descartado', 'Luva rasgada'],
    [7, 'EPI-005', 2, -3, 'Bom', null],
  ];
  for (const [n, c, q, d, condicao, observacao] of DEV)
    await api('POST', `/api/entregas/itens/${item(n, c)}/devolucao`, { quantidade: q, data: dia(d), condicao, observacao });

  const botina = (await api('GET', '/api/epis')).find(e => e.id === id('EPI-007'));
  await api('POST', '/api/estoque/ajuste', { idEpi: botina.id, novoSaldo: botina.quantidadeEstoque - 2, justificativa: 'Inventário mensal: 2 pares avariados no almoxarifado' });

  // CA vencido (para aparecer nos alertas) e colaborador desligado
  const e11 = epi['EPI-011'];
  await api('PUT', '/api/epis/' + e11.id, { ...e11, validadeCa: dia(-10) });
  for (const [k, v] of Object.entries(col)) if (k.startsWith('inativar:')) await api('DELETE', '/api/colaboradores/' + v);

  const est = await api('GET', '/api/epis');
  console.log('Pronto:', USUARIOS.length, 'usuários,', COLABORADORES.length, 'colaboradores,', EPIS.length, 'EPIs,', ENTREGAS.length, 'entregas,', DEV.length, 'devoluções.');
  for (const e of est) console.log(`  ${e.codigo} ${e.nome}: ${e.quantidadeEstoque} (mín. ${e.estoqueMinimo})`);
}

main().catch(e => { console.error(e.message); process.exit(1); });
