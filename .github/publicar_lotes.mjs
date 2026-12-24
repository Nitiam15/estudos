#!/usr/bin/env node
// Confere e publica lotes do Claude em lotes/ (usado pela tarefa agendada "Publicar lotes do Claude aprovados").
//
//   node .github/publicar_lotes.mjs --pasta <arquivos baixados> --sha <lista sha256> --chave <arquivo da chave>
//        [--publicar --mensagem "Lotes do Claude dd/mm: ..."] [--aceitar-alertas]
//   node .github/publicar_lotes.mjs --pacote <lotes-AAAA-MM-DD.tar> --sha <uma linha: sha256 do .tar> --chave ...
//
// Pacote (desde 23/12/2026): um .tar simples (tar --format=ustar -cf pacote.tar indice.bin 07-go.bin ...) com só
// arquivos comuns de nome de lote, sem pastas. A lista sha256 tem uma linha só, a do .tar; conferido o .tar, os
// arquivos de dentro seguem as mesmas conferências da pasta.
//
// Sem --publicar só confere e imprime o resumo. Com --publicar, copia para lotes/ só os arquivos da lista, atualiza
// lotes/v2 (o formato que o app 3.0 baixa, com as imagens em arquivos separados: ver lotes_v2.mjs), confere o
// git status, faz commit e push no main. Erros bloqueiam sempre; alertas (GUID removido ou posição mudada) só passam
// com --aceitar-alertas, quando o pedido os descreve. A chave é lida do arquivo e nunca é impressa.
// Saída: uma linha "RESUMO {json}" no fim; código 0 = ok, 1 = erro de uso, 2 = conferência falhou, 3 = git falhou.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gerarV2 } from './lotes_v2.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOTES = path.join(REPO, 'lotes');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const flag = (n) => args.includes(n);
const resumo = { ok: false, erros: [], alertas: [], lotes: {}, indice: null };
// (o resumo final não repete os lotes um a um: eles já saíram em linhas curtas acima)
const sair = (codigo) => { resumo.ok = codigo === 0; const { lotes, ...curto } = resumo; console.log('RESUMO ' + JSON.stringify(curto)); process.exit(codigo); };
const gitBruto = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...a) => gitBruto(...a).trim();
// arquivos alterados ou novos no clone (git status --porcelain: "XY caminho")
const alterados = () => gitBruto('status', '--porcelain', '--untracked-files=all').split('\n').filter(Boolean).map((l) => l.slice(3));

const pacote = opt('--pacote'), shaArq = opt('--sha'), chaveArq = opt('--chave');
let pasta = opt('--pasta');
if ((!pasta === !pacote) || !shaArq || !chaveArq) { resumo.erros.push('uso: --pasta ou --pacote (um dos dois), --sha e --chave são obrigatórios'); sair(1); }
const chaveTxt = fs.readFileSync(chaveArq, 'utf8').trim();
if (chaveTxt.length < 16) { resumo.erros.push('chave vazia ou curta demais'); sair(1); }
const chave = crypto.pbkdf2Sync(chaveTxt, 'estudos-lotes-v1', 200000, 32, 'sha256');
const chaveImg = crypto.pbkdf2Sync(chaveTxt, 'estudos-lotes-img-v1', 200000, 32, 'sha256');

// 1. lista sha256 ("<hash>  <arquivo>"), só nomes simples de lotes/
const NOME_LOTE = /^(indice|\d\d-[a-z0-9-]+)\.bin$/;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
let lista = fs.readFileSync(shaArq, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const m = /^([0-9a-f]{64})\s+\*?(\S+)$/.exec(l); if (!m) { resumo.erros.push('linha inválida na lista sha256: ' + l); return null; } return { sha: m[1], nome: m[2] };
}).filter(Boolean);
if (resumo.erros.length) sair(2);
// pacote: confere o SHA-256 do .tar e extrai, sem pastas nem ligações, só nomes de lote, para uma pasta temporária
const extrairTar = (buf) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lotes-pacote-')), nomes = [];
  for (let p = 0; p + 512 <= buf.length;) {
    const h = buf.subarray(p, p + 512);
    if (h.every((x) => x === 0)) break;
    const campo = (i, n) => h.subarray(i, i + n).toString('latin1').replace(/\0[\s\S]*$/, '');
    let soma = 0; for (let i = 0; i < 512; i++) soma += i >= 148 && i < 156 ? 32 : h[i];
    if (soma !== parseInt(campo(148, 8).trim(), 8)) throw new Error('cabeçalho do .tar corrompido');
    const nome = campo(0, 100).replace(/^\.\//, ''), tipo = String.fromCharCode(h[156]), tam = parseInt(campo(124, 12).trim() || '0', 8);
    if (!Number.isSafeInteger(tam) || tam < 0) throw new Error('tamanho inválido no .tar');
    const ini = p + 512; p = ini + Math.ceil(tam / 512) * 512;
    if (ini + tam > buf.length) throw new Error('.tar cortado no meio');
    if (tipo !== '0' && tipo !== '\0') throw new Error(`entrada que não é arquivo comum no .tar (${nome || '?'}, tipo ${tipo}); use tar --format=ustar só com os .bin`);
    if (campo(345, 155) || !NOME_LOTE.test(nome)) throw new Error('nome fora do padrão de lotes/ no .tar: ' + (campo(345, 155) ? campo(345, 155) + '/' : '') + nome);
    if (nomes.includes(nome)) throw new Error('arquivo repetido no .tar: ' + nome);
    fs.writeFileSync(path.join(dir, nome), buf.subarray(ini, ini + tam)); nomes.push(nome);
  }
  return { dir, nomes };
};
if (pacote) {
  const nomePac = path.basename(pacote);
  if (lista.length !== 1 || lista[0].nome !== nomePac) { resumo.erros.push(`com --pacote, a lista sha256 tem uma linha só, a de ${nomePac}`); sair(2); }
  if (!fs.existsSync(pacote)) { resumo.erros.push('falta o pacote ' + nomePac); sair(2); }
  const buf = fs.readFileSync(pacote);
  if (sha256(buf) !== lista[0].sha) { resumo.erros.push('SHA-256 não confere: ' + nomePac); sair(2); }
  try { const x = extrairTar(buf); pasta = x.dir; lista = x.nomes.map((nome) => ({ nome, sha: sha256(fs.readFileSync(path.join(x.dir, nome))) })); }
  catch (e) { resumo.erros.push(e.message); sair(2); }
  resumo.pacote = { arquivo: nomePac, arquivos: lista.length };
}
lista.forEach(({ nome }) => { if (!NOME_LOTE.test(nome)) resumo.erros.push('nome fora do padrão de lotes/: ' + nome); });
if (!lista.length) resumo.erros.push('lista sha256 vazia');
if (resumo.erros.length) sair(2);
for (const { sha, nome } of lista) {
  const arq = path.join(pasta, nome);
  if (!fs.existsSync(arq)) { resumo.erros.push('falta o arquivo ' + nome); continue; }
  if (sha256(fs.readFileSync(arq)) !== sha) resumo.erros.push(`SHA-256 não confere: ${nome}`);
}
if (resumo.erros.length) sair(2);

// 2. repositório limpo e no origin/main
try {
  if (alterados().length) resumo.erros.push('o clone tem alterações não gravadas');
  if (git('rev-parse', 'HEAD') !== git('rev-parse', 'origin/main')) resumo.erros.push('o clone não está no origin/main (faça git fetch e git reset --hard origin/main)');
} catch (e) { resumo.erros.push('git: ' + String(e.stderr || e.message).slice(0, 200)); }
if (resumo.erros.length) sair(3);

// 3. decifra e compara com o publicado
const abrir = (arq) => {
  const b = fs.readFileSync(arq);
  if (b.subarray(0, 4).toString() !== 'ELT1') throw new Error('cabeçalho ELT1 ausente');
  const d = crypto.createDecipheriv('aes-256-gcm', chave, b.subarray(4, 16)); d.setAAD(Buffer.from('ELT1')); d.setAuthTag(b.subarray(-16));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(16, -16)), d.final()])).toString('utf8'));
};
const novos = new Set(lista.map((x) => x.nome));
const RISCO = /<script|\son\w+\s*=|javascript:/i;
const IMG = new Set(['52494646', '89504e47', 'ffd8ffe0', 'ffd8ffe1', 'ffd8ffdb', 'ffd8ffee', '47494638']);
for (const nome of [...novos].filter((n) => n !== 'indice.bin').sort()) {
  let N, A = null;
  try { N = abrir(path.join(pasta, nome)); } catch (e) { resumo.erros.push(`${nome}: não decifra (${e.message})`); continue; }
  if (fs.existsSync(path.join(LOTES, nome))) { try { A = abrir(path.join(LOTES, nome)); } catch (e) { resumo.erros.push(`${nome} publicado: não decifra (${e.message})`); continue; } }
  if (!Array.isArray(N.notas)) { resumo.erros.push(`${nome}: sem notas`); continue; }
  const antes = new Map((A ? A.notas : []).map((n) => [n.guid, n])), agora = new Map(N.notas.map((n) => [n.guid, n]));
  const removidos = [...antes.keys()].filter((g) => !agora.has(g));
  const novosC = N.notas.filter((n) => !antes.has(n.guid));
  const alterados = N.notas.filter((n) => antes.has(n.guid) && JSON.stringify(n) !== JSON.stringify(antes.get(n.guid))).length;
  const posicao = N.notas.filter((n) => antes.has(n.guid) && n.posicao !== antes.get(n.guid).posicao).length;
  const risco = N.notas.filter((n) => RISCO.test(`${n.frente || ''}${n.verso || ''}`)).length;
  const mN = N.midia || {}, mA = (A && A.midia) || {};
  const imgsNovas = Object.keys(mN).filter((k) => !(k in mA)).length, imgsTrocadas = Object.keys(mN).filter((k) => k in mA && mN[k] !== mA[k]).length;
  const imgsRuins = Object.entries(mN).filter(([k, v]) => !(k in mA && mA[k] === v))
    .filter(([, v]) => !IMG.has(Buffer.from(String(v).replace(/^data:[^,]+,/, ''), 'base64').subarray(0, 4).toString('hex'))).map(([k]) => k);
  const guidsDup = N.notas.length - agora.size;
  resumo.lotes[nome] = { cards: N.notas.length, antes: A ? A.notas.length : 0, novos: novosC.length, alterados, removidos: removidos.length, posicaoMudou: posicao,
    imagensNovas: imgsNovas, imagensTrocadas: imgsTrocadas,
    ...(novosC.length ? { guidsNovos: `${novosC[0].guid} … ${novosC[novosC.length - 1].guid}`, baralhosNovos: [...new Set(novosC.map((n) => n.baralho))] } : {}) };
  if (risco) resumo.erros.push(`${nome}: ${risco} card(s) com <script, on…= ou javascript:`);
  if (imgsRuins.length) resumo.erros.push(`${nome}: imagem com formato desconhecido (${imgsRuins.slice(0, 3).join(', ')})`);
  if (guidsDup) resumo.erros.push(`${nome}: ${guidsDup} GUID(s) repetido(s)`);
  if (removidos.length) resumo.alertas.push(`${nome}: ${removidos.length} GUID(s) removido(s) (${removidos.slice(0, 3).join(', ')}${removidos.length > 3 ? '…' : ''})`);
  if (posicao) resumo.alertas.push(`${nome}: ${posicao} card(s) existente(s) com posição mudada`);
}
// índice: 19 lotes, tamanho de cada arquivo, entradas dos lotes que não vieram iguais às publicadas
const idxNovo = novos.has('indice.bin') ? path.join(pasta, 'indice.bin') : path.join(LOTES, 'indice.bin');
try {
  const I = abrir(idxNovo), IA = fs.existsSync(path.join(LOTES, 'indice.bin')) ? abrir(path.join(LOTES, 'indice.bin')) : { lotes: [] };
  const ant = new Map(IA.lotes.map((e) => [e.id, JSON.stringify(e)]));
  let cartoes = 0;
  for (const e of I.lotes) {
    cartoes += e.cartoes || 0;
    const veio = novos.has(e.arquivo), arq = path.join(veio ? pasta : LOTES, e.arquivo);
    if (!fs.existsSync(arq)) { resumo.erros.push(`índice cita ${e.arquivo}, que não existe`); continue; }
    if (fs.statSync(arq).size !== e.tamanho) resumo.erros.push(`índice: tamanho de ${e.arquivo} não confere`);
    if (!veio && ant.get(e.id) !== JSON.stringify(e)) resumo.erros.push(`índice: a entrada de ${e.arquivo} mudou, mas o arquivo não veio`);
    if (veio && ant.get(e.id) === JSON.stringify(e)) resumo.erros.push(`índice: ${e.arquivo} veio, mas a entrada no índice é a mesma (o app não vai oferecer a versão nova)`);
    if (veio && resumo.lotes[e.arquivo] && resumo.lotes[e.arquivo].cards !== e.cartoes) resumo.erros.push(`índice: ${e.arquivo} diz ${e.cartoes} cards, o lote tem ${resumo.lotes[e.arquivo].cards}`);
  }
  [...novos].filter((n) => n !== 'indice.bin' && !I.lotes.some((e) => e.arquivo === n)).forEach((n) => resumo.erros.push(`${n} veio, mas não está no índice`));
  if (I.lotes.length !== 19) resumo.alertas.push(`índice com ${I.lotes.length} lotes (eram 19)`);
  resumo.indice = { lotes: I.lotes.length, cartoes, veio: novos.has('indice.bin') };
} catch (e) { resumo.erros.push('índice: não decifra (' + e.message + ')'); }
const tot = Object.values(resumo.lotes);
resumo.total = { novos: tot.reduce((a, x) => a + x.novos, 0), alterados: tot.reduce((a, x) => a + x.alterados, 0), removidos: tot.reduce((a, x) => a + x.removidos, 0),
  posicaoMudou: tot.reduce((a, x) => a + x.posicaoMudou, 0), imagensNovas: tot.reduce((a, x) => a + x.imagensNovas, 0), imagensTrocadas: tot.reduce((a, x) => a + x.imagensTrocadas, 0) };
for (const [n, x] of Object.entries(resumo.lotes)) console.log(`${n}: ${x.cards} cards (antes ${x.antes}) · novos ${x.novos} · alterados ${x.alterados} · removidos ${x.removidos} · posição mudou ${x.posicaoMudou} · imagens novas ${x.imagensNovas}, trocadas ${x.imagensTrocadas}${x.baralhosNovos ? ' · baralhos novos: ' + x.baralhosNovos.join('; ') : ''}`);
if (resumo.erros.length) sair(2);
if (!flag('--publicar')) sair(0);
if (resumo.alertas.length && !flag('--aceitar-alertas')) { resumo.erros.push('há alertas: publique com --aceitar-alertas só se o pedido os descrever'); sair(2); }

// 4. publica: copia só os arquivos da lista, atualiza lotes/v2, confere o git status e a ausência da chave, commit e push
const mensagem = opt('--mensagem');
if (!mensagem) { resumo.erros.push('--mensagem é obrigatória com --publicar'); sair(1); }
const desfazer = () => { git('checkout', '--', '.'); git('clean', '-fdq', '--', 'lotes'); };
try {
  for (const { nome } of lista) fs.copyFileSync(path.join(pasta, nome), path.join(LOTES, nome));
  try {
    const v = gerarV2(LOTES, { aes: chave, mac: chaveImg });
    resumo.v2 = { lotes: v.lotes, convertidos: v.convertidos.length, imagensNovas: v.imagensNovas, imagensRemovidas: v.imagensRemovidas };
    console.log(`lotes/v2: ${v.convertidos.length} lote(s) convertido(s), ${v.imagensNovas} imagem(ns) nova(s), ${v.imagensRemovidas} removida(s)`);
  } catch (e) { desfazer(); resumo.erros.push('lotes/v2: ' + e.message); sair(2); }
  const mudou = alterados();
  // além dos arquivos da lista, só lotes/v2 (texto, índice e imagens gerados a partir deles)
  const fora = mudou.filter((f) => !lista.some(({ nome }) => f === 'lotes/' + nome) && !f.startsWith('lotes/v2/'));
  if (fora.length) { desfazer(); resumo.erros.push('git status mostra arquivos fora da lista: ' + fora.join(', ')); sair(3); }
  if (!mudou.length) { resumo.erros.push('nada mudou: os arquivos já estão publicados'); sair(2); }
  let achouChave = true; try { git('grep', '-q', '-F', '--untracked', chaveTxt); } catch { achouChave = false; }
  if (achouChave) { desfazer(); resumo.erros.push('o texto da chave aparece no repositório: nada foi publicado'); sair(3); }
  git('add', '--', ...mudou);
  const cfgGit = (k) => { try { return git('config', k); } catch { return ''; } };
  git('-c', 'user.name=' + (cfgGit('user.name') || 'Claude'), '-c', 'user.email=' + (cfgGit('user.email') || 'noreply@anthropic.com'), 'commit', '-q', '-m', mensagem);
  try { git('push', '-q', 'origin', 'HEAD:main'); } catch { git('pull', '-q', '--rebase', 'origin', 'main'); git('push', '-q', 'origin', 'HEAD:main'); }
  resumo.commit = git('rev-parse', '--short', 'HEAD'); resumo.arquivos = mudou;
} catch (e) { resumo.erros.push('git: ' + String(e.stderr || e.message).slice(0, 300)); sair(3); }
sair(0);
