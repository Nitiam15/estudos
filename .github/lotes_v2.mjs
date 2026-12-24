#!/usr/bin/env node
// Formato de entrega dos lotes para o app (desde a 3.0): lotes/v2/, gerado a partir dos lotes de lotes/.
//
// lotes/ continua como está (é o que a conversa de flashcards gera, lê e compara, e o que versões antigas do app leem).
// lotes/v2/ separa o texto das imagens, para que uma correção não obrigue o app a baixar de novo todas as imagens:
//   v2/indice.bin   o índice (mesmos campos do de lotes/; tamanho = do texto; tamImagens; v1 = SHA-256 do lote de origem)
//   v2/NN-xxx.bin   o lote sem as imagens: {formato, versao: 2, id, titulo, criadoEm, notas, imagens: {nome: [id, bytes]}}
//   v2/img/<id>.bin cada imagem: "ELI1" + nonce (12) + AES-256-GCM(bytes da imagem), dados adicionais "ELI1" + id
// Texto e índice usam o envelope dos lotes ("ELT1" + nonce + AES-256-GCM(gzip(JSON)), dados adicionais "ELT1").
// O id da imagem é um HMAC-SHA256 do conteúdo (32 hex), com chave derivada da chave dos lotes: a mesma imagem tem
// sempre o mesmo arquivo, e o nome público não revela nada sobre ela. Só o que mudou é regravado.
//
//   node .github/lotes_v2.mjs --chave <arquivo da chave>              gera/atualiza lotes/v2
//   node .github/lotes_v2.mjs --chave <arquivo da chave> --conferir   só confere se lotes/v2 corresponde a lotes/
// Usado também pelo publicar_lotes.mjs, depois de copiar os lotes novos. A chave nunca é impressa.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const MAG = 'ELT1', MAG_IMG = 'ELI1';
const NOME_LOTE = /^\d\d-[a-z0-9-]+\.bin$/, NOME_IMG = /^[0-9a-f]{32}\.bin$/;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function chaves(chaveTxt) {
  return {
    aes: crypto.pbkdf2Sync(chaveTxt, 'estudos-lotes-v1', 200000, 32, 'sha256'),
    mac: crypto.pbkdf2Sync(chaveTxt, 'estudos-lotes-img-v1', 200000, 32, 'sha256'),
  };
}
export function abrir(buf, aes) {
  if (buf.subarray(0, 4).toString() !== MAG) throw new Error('cabeçalho ELT1 ausente');
  const d = crypto.createDecipheriv('aes-256-gcm', aes, buf.subarray(4, 16)); d.setAAD(Buffer.from(MAG)); d.setAuthTag(buf.subarray(-16));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(buf.subarray(16, -16)), d.final()])).toString('utf8'));
}
export function cifrar(obj, aes) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', aes, iv); c.setAAD(Buffer.from(MAG));
  const ct = Buffer.concat([c.update(zlib.gzipSync(Buffer.from(JSON.stringify(obj)), { level: 9 })), c.final()]);
  return Buffer.concat([Buffer.from(MAG), iv, ct, c.getAuthTag()]);
}
export const idImagem = (bytes, mac) => crypto.createHmac('sha256', mac).update(bytes).digest('hex').slice(0, 32);
export function cifrarImagem(bytes, id, aes) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', aes, iv); c.setAAD(Buffer.from(MAG_IMG + id));
  return Buffer.concat([Buffer.from(MAG_IMG), iv, c.update(bytes), c.final(), c.getAuthTag()]);
}
export function abrirImagem(buf, id, aes) {
  if (buf.subarray(0, 4).toString() !== MAG_IMG) throw new Error('cabeçalho ELI1 ausente');
  const d = crypto.createDecipheriv('aes-256-gcm', aes, buf.subarray(4, 16)); d.setAAD(Buffer.from(MAG_IMG + id)); d.setAuthTag(buf.subarray(-16));
  return Buffer.concat([d.update(buf.subarray(16, -16)), d.final()]);
}
const bytesDe = (b64) => Buffer.from(String(b64).replace(/^data:[^,]*,/, ''), 'base64');

// Gera ou atualiza lotes/v2 a partir de lotes/. Lote cujo arquivo de origem não mudou (mesmo SHA-256) fica como está.
// Devolve um resumo; com conferir = true não grava nada e lista as diferenças em resumo.problemas.
export function gerarV2(lotesDir, k, { conferir = false } = {}) {
  const v2 = path.join(lotesDir, 'v2'), imgDir = path.join(v2, 'img');
  const r = { lotes: 0, convertidos: [], imagens: 0, imagensNovas: 0, imagensRemovidas: 0, lotesRemovidos: 0, bytesTexto: 0, bytesImagens: 0, problemas: [] };
  const I1 = abrir(fs.readFileSync(path.join(lotesDir, 'indice.bin')), k.aes);
  const arqI2 = path.join(v2, 'indice.bin');
  const I2 = fs.existsSync(arqI2) ? abrir(fs.readFileSync(arqI2), k.aes) : { versao: 2, lotes: [] };
  const ant = new Map((I2.lotes || []).map((e) => [e.id, e]));
  if (!conferir) fs.mkdirSync(imgDir, { recursive: true });
  const usadas = new Set(), entradas = [];
  for (const e of I1.lotes) {
    if (!NOME_LOTE.test(e.arquivo)) { r.problemas.push(`nome de lote inesperado no índice: ${e.arquivo}`); continue; }
    const orig = fs.readFileSync(path.join(lotesDir, e.arquivo)), shaOrig = sha256(orig), arq2 = path.join(v2, e.arquivo);
    const a = ant.get(e.id);
    if (a && a.v1 === shaOrig && a.arquivo === e.arquivo && fs.existsSync(arq2)) {
      const D2 = abrir(fs.readFileSync(arq2), k.aes);
      Object.values(D2.imagens || {}).forEach(([id]) => usadas.add(id));
      entradas.push({ ...e, tamanho: a.tamanho, imagens: a.imagens, tamImagens: a.tamImagens, v1: shaOrig });
      continue;
    }
    if (conferir) { r.problemas.push(`${e.arquivo}: lotes/v2 não corresponde ao lote de lotes/`); continue; }
    const D1 = abrir(orig, k.aes);
    if (D1.formato !== 'lote-estudos' || D1.id !== e.id) throw new Error(`${e.arquivo}: o lote não confere com o índice`);
    const imagens = {}; let tamImagens = 0;
    for (const [nome, b64] of Object.entries(D1.midia || {})) {
      const bytes = bytesDe(b64), id = idImagem(bytes, k.mac), arq = path.join(imgDir, id + '.bin');
      if (!fs.existsSync(arq)) { fs.writeFileSync(arq, cifrarImagem(bytes, id, k.aes)); r.imagensNovas++; }
      imagens[nome] = [id, bytes.length]; usadas.add(id); tamImagens += bytes.length;
    }
    const { midia: _m, ...resto } = D1;
    const buf = cifrar({ ...resto, versao: 2, imagens }, k.aes);
    fs.writeFileSync(arq2, buf);
    entradas.push({ ...e, tamanho: buf.length, imagens: Object.keys(imagens).length, tamImagens, v1: shaOrig });
    r.convertidos.push(e.arquivo);
  }
  // o que ficou sem uso: lote retirado do índice e imagem que nenhum lote cita
  const sobras = (dir, re, uso) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => re.test(f) && !uso(f));
  const lotesSobra = sobras(v2, NOME_LOTE, (f) => entradas.some((e) => e.arquivo === f));
  const imgsSobra = sobras(imgDir, NOME_IMG, (f) => usadas.has(f.slice(0, 32)));
  const faltam = [...usadas].filter((id) => !fs.existsSync(path.join(imgDir, id + '.bin')));
  if (conferir) {
    lotesSobra.forEach((f) => r.problemas.push(`v2/${f} não está no índice`));
    imgsSobra.forEach((f) => r.problemas.push(`v2/img/${f} sem uso`));
    faltam.forEach((id) => r.problemas.push(`falta v2/img/${id}.bin`));
    const chaveIdx = (l) => JSON.stringify(l.map(({ tamanho: _t, imagens: _i, tamImagens: _ti, ...x }) => x));
    if (chaveIdx(entradas) !== chaveIdx((I2.lotes || []).filter((e) => entradas.some((x) => x.id === e.id)))) r.problemas.push('v2/indice.bin não corresponde ao índice de lotes/');
  } else {
    if (faltam.length) throw new Error(`faltam ${faltam.length} imagem(ns) em lotes/v2/img`);
    lotesSobra.forEach((f) => fs.unlinkSync(path.join(v2, f))); r.lotesRemovidos = lotesSobra.length;
    imgsSobra.forEach((f) => fs.unlinkSync(path.join(imgDir, f))); r.imagensRemovidas = imgsSobra.length;
    // o índice só é regravado se mudou (cada gravação sai diferente, pelo nonce)
    if (JSON.stringify(entradas) !== JSON.stringify(I2.lotes || []) || !fs.existsSync(arqI2)) fs.writeFileSync(arqI2, cifrar({ versao: 2, lotes: entradas }, k.aes));
  }
  r.lotes = entradas.length; r.imagens = usadas.size;
  r.bytesTexto = entradas.reduce((s, e) => s + (e.tamanho || 0), 0);
  r.bytesImagens = [...usadas].reduce((s, id) => s + (fs.existsSync(path.join(imgDir, id + '.bin')) ? fs.statSync(path.join(imgDir, id + '.bin')).size : 0), 0);
  return r;
}

// uso direto pela linha de comando
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const chaveArq = opt('--chave'), lotesDir = opt('--lotes') || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'lotes');
  if (!chaveArq) { console.error('uso: node .github/lotes_v2.mjs --chave <arquivo> [--conferir] [--lotes <pasta>]'); process.exit(1); }
  const txt = fs.readFileSync(chaveArq, 'utf8').trim();
  if (txt.length < 16) { console.error('chave vazia ou curta demais'); process.exit(1); }
  try {
    const r = gerarV2(lotesDir, chaves(txt), { conferir: args.includes('--conferir') });
    console.log('V2 ' + JSON.stringify(r));
    process.exit(r.problemas.length ? 2 : 0);
  } catch (e) { console.error('V2 erro: ' + e.message); process.exit(2); }
}
