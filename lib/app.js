// API do Sistema de EPI em Node.js (para rodar na Vercel).
// Mesmas rotas, regras e respostas da versão Java/Spring Boot.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, transacao, garantirBanco, hoje, horaAgora, agora } from './db.js';

/* ===================== erros e validação ===================== */

class HttpErro extends Error {
  constructor(status, corpo) { super(corpo?.erro || String(status)); this.status = status; this.corpo = corpo; }
}
const regra = msg => new HttpErro(400, { erro: msg });               // RegraNegocioException
const formato = () => new HttpErro(400, { erro: 'Dados em formato incorreto.' });
const naoEncontrado = () => new HttpErro(404, null);

class Validador {
  constructor() { this.campos = {}; }
  falha(campo, msg) { if (!(campo in this.campos)) this.campos[campo] = msg; }
  naoVazio(obj, campo, nome = campo) {
    const v = obj[campo];
    if (v == null || String(v).trim() === '') this.falha(nome, 'não deve estar em branco');
  }
  naoNulo(v, nome) { if (v == null) this.falha(nome, 'não deve ser nulo'); }
  min(v, m, nome) { if (v < m) this.falha(nome, 'deve ser maior que ou igual à ' + m); }
  fim() {
    const k = Object.keys(this.campos);
    if (k.length) throw regra('Dados inválidos: {' + k.map(c => c + '=' + this.campos[c]).join(', ') + '}');
  }
}

// Conversões no estilo do Jackson (JSON -> Java)
const texto = v => (v == null ? null : typeof v === 'object' ? (() => { throw formato(); })() : String(v));
function inteiro(v) {                    // int primitivo: ausente = 0
  if (v == null || v === '') return 0;
  const n = Number(v);
  if (!Number.isInteger(n)) throw formato();
  return n;
}
function id(v) {                         // Long: ausente = null
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n)) throw formato();
  return n;
}
function data(v) {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) throw formato();
  return v;
}
function bool(v, padrao) {
  if (v == null) return padrao;
  if (typeof v === 'boolean') return v;
  if (v === 'true') return true;
  if (v === 'false') return false;
  throw formato();
}
const PERFIS = ['ADMIN', 'GESTOR', 'CONSULTA'];
function perfil(v) {
  if (v == null) return null;
  if (!PERFIS.includes(v)) throw formato();
  return v;
}

/* ===================== JSON de saída ===================== */

const jColaborador = r => r && ({
  id: r.id_colaborador, nome: r.nome, cpf: r.cpf, matricula: r.matricula, cargo: r.cargo,
  setor: r.setor, telefone: r.telefone, dataAdmissao: r.data_admissao, ativo: r.ativo,
});
const jEpi = r => r && ({
  id: r.id_epi, codigo: r.codigo, nome: r.nome, categoria: r.categoria, fabricante: r.fabricante,
  numeroCa: r.numero_ca, validadeCa: r.validade_ca, validadeFisica: r.validade_fisica,
  estoqueMinimo: r.estoque_minimo, quantidadeEstoque: r.quantidade_estoque,
  reutilizavel: r.reutilizavel, descricao: r.descricao, ativo: r.ativo,
});
// A senha nunca sai na API
const jUsuario = r => r && ({
  id: r.id_usuario, nome: r.nome, email: r.email, perfil: r.perfil, ativo: r.ativo, dataCadastro: r.data_cadastro,
});

async function mapa(c, tabela, chave, conv) {
  const { rows } = await c.query(`SELECT * FROM ${tabela}`);
  return new Map(rows.map(r => [r[chave], conv(r)]));
}

async function montarEntregas(c, where = '', params = []) {
  const { rows: ents } = await c.query(`SELECT * FROM entrega ${where} ORDER BY id_entrega`, params);
  if (!ents.length) return [];
  const ids = ents.map(e => e.id_entrega);
  const { rows: itens } = await c.query(
    'SELECT * FROM item_entrega WHERE id_entrega = ANY($1) ORDER BY id_item_entrega', [ids]);
  const [cols, usus, epis] = await Promise.all([
    mapa(c, 'colaborador', 'id_colaborador', jColaborador),
    mapa(c, 'usuario', 'id_usuario', jUsuario),
    mapa(c, 'epi', 'id_epi', jEpi),
  ]);
  return ents.map(e => ({
    id: e.id_entrega, dataEntrega: e.data_entrega, dataPrevistaDevolucao: e.data_prevista_devolucao,
    observacao: e.observacao, colaborador: cols.get(e.id_colaborador), usuario: usus.get(e.id_usuario),
    itens: itens.filter(i => i.id_entrega === e.id_entrega).map(i => jItem(i, epis.get(i.id_epi))),
  }));
}
const jItem = (i, epi) => ({
  id: i.id_item_entrega, epi, quantidade: i.quantidade, quantidadeDevolvida: i.quantidade_devolvida, condicao: i.condicao,
});

/* ===================== autenticação (HTTP Basic) ===================== */

const cacheSenha = new Map(); // evita refazer o bcrypt (lento) a cada requisição
async function autenticar(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return null;
  const dec = Buffer.from(h.slice(6), 'base64').toString('utf8');
  const i = dec.indexOf(':');
  if (i < 0) return null;
  const email = dec.slice(0, i), senha = dec.slice(i + 1);
  const { rows } = await pool.query('SELECT * FROM usuario WHERE email = $1', [email]);
  const u = rows[0];
  if (!u || !u.ativo) return null;
  const chave = crypto.createHash('sha256').update(u.senha + '\0' + senha).digest('hex');
  if (!cacheSenha.has(chave)) {
    const hash = u.senha.replace(/^\$2[by]\$/, '$2a$');
    if (!(await bcrypt.compare(senha, hash))) return null;
    if (cacheSenha.size > 500) cacheSenha.clear();
    cacheSenha.set(chave, true);
  }
  return u;
}

/* ===================== rotas ===================== */

const rotas = [];
const rota = (metodo, padrao, fn) =>
  rotas.push({ metodo, re: new RegExp('^' + padrao.replace(/:(\w+)/g, '(?<$1>\\d+)') + '$'), fn });

// ---- auth
rota('GET', '/api/auth/me', ({ u }) => ({ id: u.id_usuario, nome: u.nome, email: u.email, perfil: u.perfil }));

// ---- colaboradores
function lerColaborador(b) {
  const v = new Validador();
  v.naoVazio(b, 'nome'); v.naoVazio(b, 'cpf'); v.naoVazio(b, 'matricula');
  v.fim();
  return [texto(b.nome), texto(b.cpf), texto(b.matricula), texto(b.cargo), texto(b.setor),
    texto(b.telefone), data(b.dataAdmissao), bool(b.ativo, true)];
}
rota('GET', '/api/colaboradores', async () =>
  (await pool.query('SELECT * FROM colaborador ORDER BY id_colaborador')).rows.map(jColaborador));
rota('POST', '/api/colaboradores', async ({ body }) => {
  const p = lerColaborador(body);
  const { rows } = await pool.query(
    `INSERT INTO colaborador (nome, cpf, matricula, cargo, setor, telefone, data_admissao, ativo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`, p);
  return jColaborador(rows[0]);
});
rota('PUT', '/api/colaboradores/:id', async ({ params, body }) => {
  const p = lerColaborador(body);
  const { rows } = await pool.query(
    `UPDATE colaborador SET nome=$1, cpf=$2, matricula=$3, cargo=$4, setor=$5, telefone=$6, data_admissao=$7, ativo=$8
     WHERE id_colaborador=$9 RETURNING *`, [...p, params.id]);
  if (!rows[0]) throw naoEncontrado();
  return jColaborador(rows[0]);
});
rota('DELETE', '/api/colaboradores/:id', async ({ params }) => {
  const r = await pool.query('UPDATE colaborador SET ativo=false WHERE id_colaborador=$1', [params.id]);
  if (!r.rowCount) throw naoEncontrado();
  return SEM_CONTEUDO;
});

// ---- EPIs
function lerEpi(b) {
  const v = new Validador();
  for (const c of ['codigo', 'nome', 'categoria', 'fabricante', 'numeroCa']) v.naoVazio(b, c);
  const validadeCa = data(b.validadeCa);
  v.naoNulo(validadeCa, 'validadeCa');
  const min = inteiro(b.estoqueMinimo);
  v.min(min, 0, 'estoqueMinimo');
  v.fim();
  return [texto(b.codigo), texto(b.nome), texto(b.categoria), texto(b.fabricante), texto(b.numeroCa),
    validadeCa, data(b.validadeFisica), min, bool(b.reutilizavel, true), texto(b.descricao), bool(b.ativo, true)];
}
rota('GET', '/api/epis', async () => (await pool.query('SELECT * FROM epi ORDER BY id_epi')).rows.map(jEpi));
// Novo EPI sempre nasce com estoque 0; o saldo entra por /api/estoque/entrada
rota('POST', '/api/epis', async ({ body }) => {
  const { rows } = await pool.query(
    `INSERT INTO epi (codigo, nome, categoria, fabricante, numero_ca, validade_ca, validade_fisica,
                      estoque_minimo, reutilizavel, descricao, ativo, quantidade_estoque)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0) RETURNING *`, lerEpi(body));
  return jEpi(rows[0]);
});
// Editar o cadastro nunca altera o saldo de estoque
rota('PUT', '/api/epis/:id', async ({ params, body }) => {
  const { rows } = await pool.query(
    `UPDATE epi SET codigo=$1, nome=$2, categoria=$3, fabricante=$4, numero_ca=$5, validade_ca=$6,
                    validade_fisica=$7, estoque_minimo=$8, reutilizavel=$9, descricao=$10, ativo=$11
     WHERE id_epi=$12 RETURNING *`, [...lerEpi(body), params.id]);
  if (!rows[0]) throw naoEncontrado();
  return jEpi(rows[0]);
});
rota('DELETE', '/api/epis/:id', async ({ params }) => {
  const r = await pool.query('UPDATE epi SET ativo=false WHERE id_epi=$1', [params.id]);
  if (!r.rowCount) throw naoEncontrado();
  return SEM_CONTEUDO;
});

// ---- estoque
async function epiAtivo(c, idEpi) {
  const { rows } = await c.query('SELECT * FROM epi WHERE id_epi=$1 FOR UPDATE', [idEpi]);
  if (!rows[0]) throw regra('EPI não encontrado.');
  if (!rows[0].ativo) throw regra('EPI inativo.');
  return rows[0];
}
async function movimentar(c, { tipo, idEpi, quantidade, idColaborador = null, idUsuario, referencia, observacao = null, quando = null }) {
  await c.query(
    `INSERT INTO movimentacao (data_hora, tipo, id_epi, quantidade, id_colaborador, id_usuario, referencia, observacao)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [quando || agora(), tipo, idEpi, quantidade, idColaborador, idUsuario, referencia, observacao]);
}
rota('POST', '/api/estoque/entrada', async ({ body, u }) => {
  const v = new Validador();
  const idEpi = id(body.idEpi), q = inteiro(body.quantidade);
  v.naoNulo(idEpi, 'idEpi'); v.min(q, 1, 'quantidade'); v.fim();
  return transacao(async c => {
    await epiAtivo(c, idEpi);
    const { rows } = await c.query(
      'UPDATE epi SET quantidade_estoque = quantidade_estoque + $1 WHERE id_epi=$2 RETURNING *', [q, idEpi]);
    await movimentar(c, { tipo: 'ENTRADA', idEpi, quantidade: q, idUsuario: u.id_usuario, referencia: '—', observacao: texto(body.observacao) });
    return jEpi(rows[0]);
  });
});
rota('POST', '/api/estoque/ajuste', async ({ body, u }) => {
  const v = new Validador();
  const idEpi = id(body.idEpi), saldo = inteiro(body.novoSaldo);
  v.naoNulo(idEpi, 'idEpi'); v.min(saldo, 0, 'novoSaldo'); v.naoVazio(body, 'justificativa'); v.fim();
  return transacao(async c => {
    const epi = await epiAtivo(c, idEpi);
    const diferenca = saldo - epi.quantidade_estoque;
    const { rows } = await c.query('UPDATE epi SET quantidade_estoque=$1 WHERE id_epi=$2 RETURNING *', [saldo, idEpi]);
    await movimentar(c, { tipo: 'AJUSTE', idEpi, quantidade: diferenca, idUsuario: u.id_usuario, referencia: '—', observacao: texto(body.justificativa) });
    return jEpi(rows[0]);
  });
});
rota('GET', '/api/movimentacoes', async () => {
  const c = pool;
  const { rows } = await c.query('SELECT * FROM movimentacao ORDER BY id_movimentacao');
  const [cols, usus, epis] = await Promise.all([
    mapa(c, 'colaborador', 'id_colaborador', jColaborador),
    mapa(c, 'usuario', 'id_usuario', jUsuario),
    mapa(c, 'epi', 'id_epi', jEpi),
  ]);
  return rows.map(m => ({
    id: m.id_movimentacao, dataHora: m.data_hora, tipo: m.tipo, epi: epis.get(m.id_epi), quantidade: m.quantidade,
    colaborador: m.id_colaborador == null ? null : cols.get(m.id_colaborador), usuario: usus.get(m.id_usuario),
    referencia: m.referencia, observacao: m.observacao,
  }));
});

// ---- entregas
rota('GET', '/api/entregas', () => montarEntregas(pool));
rota('GET', '/api/entregas/:id', async ({ params }) => {
  const [e] = await montarEntregas(pool, 'WHERE id_entrega=$1', [params.id]);
  if (!e) throw naoEncontrado();
  return e;
});
rota('POST', '/api/entregas', async ({ body, u }) => {
  const v = new Validador();
  const idColaborador = id(body.idColaborador);
  v.naoNulo(idColaborador, 'idColaborador');
  if (body.itens != null && !Array.isArray(body.itens)) throw formato();
  const itens = (body.itens || []).map((it, k) => {
    if (it == null || typeof it !== 'object') throw formato();
    const r = { idEpi: id(it.idEpi), quantidade: inteiro(it.quantidade) };
    v.naoNulo(r.idEpi, `itens[${k}].idEpi`); v.min(r.quantidade, 1, `itens[${k}].quantidade`);
    return r;
  });
  if (!itens.length) v.falha('itens', 'não deve estar vazio');
  v.fim();
  const dataPrev = data(body.dataPrevistaDevolucao);
  const dataEnt = data(body.dataEntrega) || hoje();

  const idEntrega = await transacao(async c => {
    const { rows: [col] } = await c.query('SELECT * FROM colaborador WHERE id_colaborador=$1', [idColaborador]);
    if (!col) throw regra('Colaborador não encontrado.');
    if (!col.ativo) throw regra('Não é possível entregar EPI a colaborador inativo.');
    if (dataPrev && dataPrev < dataEnt) throw regra('A previsão de devolução não pode ser anterior à data da entrega.');

    // Junta itens repetidos do mesmo EPI
    const totais = new Map();
    for (const it of itens) totais.set(it.idEpi, (totais.get(it.idEpi) || 0) + it.quantidade);

    for (const [idEpi, q] of totais) {
      const { rows: [epi] } = await c.query('SELECT * FROM epi WHERE id_epi=$1 FOR UPDATE', [idEpi]);
      if (!epi) throw regra('EPI não encontrado: ' + idEpi);
      if (!epi.ativo) throw regra('EPI inativo: ' + epi.nome);
      if (epi.validade_ca && epi.validade_ca < hoje()) throw regra('CA vencido para o EPI: ' + epi.nome);
      if (epi.quantidade_estoque < q)
        throw regra(`Estoque insuficiente de ${epi.nome} (disponível: ${epi.quantidade_estoque}).`);
    }
    const { rows: [ent] } = await c.query(
      `INSERT INTO entrega (data_entrega, data_prevista_devolucao, observacao, id_colaborador, id_usuario)
       VALUES ($1,$2,$3,$4,$5) RETURNING id_entrega`,
      [dataEnt, dataPrev, texto(body.observacao), idColaborador, u.id_usuario]);
    for (const [idEpi, q] of totais) {
      await c.query('UPDATE epi SET quantidade_estoque = quantidade_estoque - $1 WHERE id_epi=$2', [q, idEpi]);
      await c.query('INSERT INTO item_entrega (id_entrega, id_epi, quantidade) VALUES ($1,$2,$3)', [ent.id_entrega, idEpi, q]);
      await movimentar(c, { tipo: 'ENTREGA', idEpi, quantidade: q, idColaborador, idUsuario: u.id_usuario, referencia: 'E-' + ent.id_entrega });
    }
    return ent.id_entrega;
  });
  const [e] = await montarEntregas(pool, 'WHERE id_entrega=$1', [idEntrega]);
  return { status: 201, corpo: e };
});
const CONDICOES = ['Bom', 'Danificado', 'Descartado'];
rota('POST', '/api/entregas/itens/:idItem/devolucao', async ({ params, body, u }) => {
  const v = new Validador();
  const q = inteiro(body.quantidade);
  v.min(q, 1, 'quantidade'); v.naoVazio(body, 'condicao'); v.fim();
  const dt = data(body.data), condicao = texto(body.condicao), obsIn = texto(body.observacao);

  return transacao(async c => {
    const { rows: [item] } = await c.query(
      `SELECT i.*, e.id_colaborador FROM item_entrega i JOIN entrega e ON e.id_entrega = i.id_entrega
       WHERE i.id_item_entrega=$1 FOR UPDATE OF i`, [params.idItem]);
    if (!item) throw regra('Item da entrega não encontrado.');
    const { rows: [epi] } = await c.query('SELECT * FROM epi WHERE id_epi=$1 FOR UPDATE', [item.id_epi]);
    if (!epi.reutilizavel) throw regra('EPI consumível não gera devolução.');
    if (!CONDICOES.includes(condicao)) throw regra('Condição inválida (use Bom, Danificado ou Descartado).');
    const pendente = item.quantidade - item.quantidade_devolvida;
    if (q < 1 || q > pendente) throw regra(`Quantidade deve estar entre 1 e ${pendente} (saldo pendente).`);

    const { rows: [novo] } = await c.query(
      `UPDATE item_entrega SET quantidade_devolvida = quantidade_devolvida + $1, condicao=$2
       WHERE id_item_entrega=$3 RETURNING *`, [q, condicao, item.id_item_entrega]);
    // Só volta ao estoque o que está em bom estado
    let epiAtual = epi;
    if (condicao === 'Bom')
      epiAtual = (await c.query('UPDATE epi SET quantidade_estoque = quantidade_estoque + $1 WHERE id_epi=$2 RETURNING *', [q, epi.id_epi])).rows[0];
    const obs = condicao + (obsIn == null || obsIn.trim() === '' ? '' : ' · ' + obsIn);
    await movimentar(c, {
      tipo: 'DEVOLUCAO', idEpi: epi.id_epi, quantidade: q, idColaborador: item.id_colaborador, idUsuario: u.id_usuario,
      referencia: 'E-' + item.id_entrega, observacao: obs, quando: dt ? dt + 'T' + horaAgora() : null,
    });
    return jItem(novo, jEpi(epiAtual));
  });
});

// ---- usuários (alterações só ADMIN)
async function garantirUmAdmin(c, removeAdmin) {
  if (!removeAdmin) return;
  const { rows } = await c.query(`SELECT count(*)::int AS n FROM usuario WHERE perfil='ADMIN' AND ativo`);
  if (rows[0].n <= 1) throw regra('Não é possível remover o último administrador ativo.');
}
function lerUsuario(b) {
  const v = new Validador();
  v.naoVazio(b, 'nome'); v.naoVazio(b, 'email');
  if (b.email != null && String(b.email).trim() !== '' && !/^[^@\s]+@[^@\s]+$/.test(String(b.email)))
    v.falha('email', 'deve ser um endereço de e-mail bem formado');
  const p = perfil(b.perfil);
  v.naoNulo(p, 'perfil');
  v.fim();
  return { nome: texto(b.nome), email: texto(b.email), senha: texto(b.senha), perfil: p, ativo: bool(b.ativo, true) };
}
rota('GET', '/api/usuarios', async () =>
  (await pool.query('SELECT * FROM usuario ORDER BY id_usuario')).rows.map(jUsuario));
rota('POST', '/api/usuarios', async ({ body }) => {
  const x = lerUsuario(body);
  if (x.senha == null || x.senha.length < 6) throw regra('A senha deve ter ao menos 6 caracteres.');
  const { rows } = await pool.query(
    `INSERT INTO usuario (nome, email, senha, perfil, ativo, data_cadastro) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [x.nome, x.email, await bcrypt.hash(x.senha, 10), x.perfil, x.ativo, hoje()]);
  return jUsuario(rows[0]);
});
rota('PUT', '/api/usuarios/:id', async ({ params, body }) => {
  const x = lerUsuario(body);
  return transacao(async c => {
    const { rows: [atual] } = await c.query('SELECT * FROM usuario WHERE id_usuario=$1 FOR UPDATE', [params.id]);
    if (!atual) throw naoEncontrado();
    await c.query(`SELECT 1 FROM usuario WHERE perfil='ADMIN' AND ativo FOR UPDATE`);
    await garantirUmAdmin(c, atual.perfil === 'ADMIN' && atual.ativo && (x.perfil !== 'ADMIN' || !x.ativo));
    let senha;
    if (x.senha == null || x.senha.trim() === '') senha = atual.senha;      // em branco = mantém a senha
    else if (x.senha.length < 6) throw regra('A senha deve ter ao menos 6 caracteres.');
    else senha = await bcrypt.hash(x.senha, 10);
    const { rows } = await c.query(
      `UPDATE usuario SET nome=$1, email=$2, senha=$3, perfil=$4, ativo=$5 WHERE id_usuario=$6 RETURNING *`,
      [x.nome, x.email, senha, x.perfil, x.ativo, params.id]);
    return jUsuario(rows[0]);
  });
});
rota('DELETE', '/api/usuarios/:id', async ({ params }) => transacao(async c => {
  const { rows: [u] } = await c.query('SELECT * FROM usuario WHERE id_usuario=$1 FOR UPDATE', [params.id]);
  if (!u) throw naoEncontrado();
  await c.query(`SELECT 1 FROM usuario WHERE perfil='ADMIN' AND ativo FOR UPDATE`);
  await garantirUmAdmin(c, u.perfil === 'ADMIN' && u.ativo);
  await c.query('UPDATE usuario SET ativo=false WHERE id_usuario=$1', [params.id]);
  return SEM_CONTEUDO;
}));

const SEM_CONTEUDO = { status: 204, corpo: undefined };

/* ===================== handler HTTP ===================== */

function enviar(res, status, corpo) {
  res.statusCode = status;
  if (corpo === undefined || corpo === null) return res.end();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(corpo));
}

async function lerCorpo(req) {
  if (req.body !== undefined) {                  // a Vercel já entrega o corpo pronto
    if (typeof req.body === 'string') return req.body ? JSON.parse(req.body) : {};
    if (Buffer.isBuffer(req.body)) return req.body.length ? JSON.parse(req.body.toString('utf8')) : {};
    return req.body ?? {};
  }
  const partes = [];
  for await (const p of req) partes.push(p);
  const s = Buffer.concat(partes).toString('utf8');
  return s ? JSON.parse(s) : {};
}

function caminho(req) {
  const u = new URL(req.url, 'http://x');
  const r = u.searchParams.get('__rota');
  const p = r != null ? '/api/' + r : u.pathname;
  return p.replace(/\/+$/, '') || '/';
}

export async function handle(req, res) {
  try {
    try { await garantirBanco(); } catch (e) {
      console.error('Falha ao preparar o banco:', e);
      const msg = String(e.message || e).replace(/postgres(ql)?:\/\/[^\s]+/g, '[url]');
      return enviar(res, 503, { erro: 'Banco de dados indisponível: ' + msg });
    }
    const metodo = req.method.toUpperCase();
    const path = caminho(req);

    // 401 sem WWW-Authenticate: o navegador não abre o pop-up de login
    const u = await autenticar(req);
    if (!u) return enviar(res, 401, null);

    // Leitura: qualquer perfil logado. Usuários: só ADMIN. Demais alterações: ADMIN e GESTOR.
    if (metodo !== 'GET') {
      const ok = path.startsWith('/api/usuarios') ? u.perfil === 'ADMIN' : ['ADMIN', 'GESTOR'].includes(u.perfil);
      if (!ok) return enviar(res, 403, null);
    }

    let achou = null, params = {};
    for (const r of rotas) {
      const m = r.re.exec(path);
      if (m) { achou = achou || {}; if (r.metodo === metodo) { achou = r; params = m.groups || {}; break; } }
    }
    if (!achou) return enviar(res, 404, null);
    if (!achou.fn) return enviar(res, 405, null);

    let body = {};
    if (['POST', 'PUT'].includes(metodo)) {
      try { body = await lerCorpo(req); } catch { throw formato(); }
      if (body == null || typeof body !== 'object' || Array.isArray(body)) throw formato();
    }
    const r = await achou.fn({ params, body, u });
    if (r && typeof r === 'object' && 'status' in r && 'corpo' in r) return enviar(res, r.status, r.corpo);
    return enviar(res, 200, r);
  } catch (e) {
    if (e instanceof HttpErro) return enviar(res, e.status, e.corpo);
    if (e.code === '23505')
      return enviar(res, 409, { erro: 'Registro duplicado (CPF, matrícula, código ou e-mail já cadastrado).' });
    if (e.code === '22001') return enviar(res, 400, { erro: 'Dados inválidos: texto maior que o permitido.' });
    console.error(e);
    return enviar(res, 500, { erro: 'Erro interno no servidor.' });
  }
}
