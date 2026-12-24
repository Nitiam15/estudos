/* ---------- lotes do Claude: cartões enviados direto ao app ----------
   O Claude, no projeto de flashcards, publica cada lote aprovado na pasta lotes/ deste site, cifrado (AES-GCM com
   chave derivada da "chave dos lotes" por PBKDF2): o repositório é público, e só quem tem a chave lê. O índice
   (lotes/indice.bin) lista os lotes; o app importa os novos ou reenviados e guarda o que já importou na configuração,
   que sincroniza entre os aparelhos (um lote importado num aparelho não é importado de novo no outro).
   Desde a 3.0 o app lê lotes/v2 (gerado no repositório a partir de lotes/ pelo .github/lotes_v2.mjs): o texto de cada
   lote sem as imagens, e cada imagem num arquivo próprio, v2/img/<id>.bin, com o id tirado do conteúdo. Numa
   correção, só baixa o texto e as imagens cujo id mudou. Lote que ainda não está em v2 (ou com outra versão) vem de
   lotes/, como antes. */
const LOTES_SAL = "estudos-lotes-v1", LOTES_ITER = 200000, LOTES_MAGICO = "ELT1", LOTES_IMG = "ELI1";
const ID_IMG = /^[0-9a-f]{32}$/;
const Lotes = {
  _k: null, _kTexto: null,
  async chave(texto) {
    if (this._kTexto === texto && this._k) return this._k;
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(texto), "PBKDF2", false, ["deriveKey"]);
    this._k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode(LOTES_SAL), iterations: LOTES_ITER, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt", "encrypt"]);
    this._kTexto = texto;
    return this._k;
  },
  // arquivo: "ELT1" + nonce (12 bytes) + JSON comprimido (gzip) e cifrado
  async abrir(buf, texto) {
    const b = new Uint8Array(buf), mag = new TextEncoder().encode(LOTES_MAGICO);
    if (b.length < 32 || mag.some((x, i) => b[i] !== x)) throw new Error("arquivo de lote inválido");
    let claro;
    try { claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16), additionalData: mag }, await this.chave(texto), b.slice(16)); }
    catch { throw new Error("a chave dos lotes não abre este arquivo (confira a chave em Ajustes)"); }
    const txt = await new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    return JSON.parse(txt);
  },
  // o mesmo formato, no sentido contrário (o relatório de avaliações que vai para o Claude)
  async cifrar(obj, texto) {
    const mag = new TextEncoder().encode(LOTES_MAGICO), iv = crypto.getRandomValues(new Uint8Array(12));
    const gz = new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: mag }, await this.chave(texto), gz));
    const out = new Uint8Array(4 + 12 + c.length); out.set(mag); out.set(iv, 4); out.set(c, 16);
    return out;
  },
  async baixar(nome, texto) {
    const r = await fetch(`lotes/${nome}?t=${Date.now()}`, { cache: "no-store" });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`não foi possível baixar ${nome} (HTTP ${r.status})`);
    return this.abrir(await r.arrayBuffer(), texto);
  },
  // os dois índices: de cada lote, a entrada de v2 quando ela é da mesma versão (hash) da de lotes/
  async indice(texto) {
    const [d1, d2] = await Promise.all([this.baixar("indice.bin", texto), this.baixar("v2/indice.bin", texto).catch(() => null)]);
    const valida = (l) => l && l.id && l.arquivo && /^[\w.-]+$/.test(l.arquivo);
    const v2 = new Map((d2 && Array.isArray(d2.lotes) ? d2.lotes : []).filter(valida).map((l) => [l.id, l]));
    return (d1 && Array.isArray(d1.lotes) ? d1.lotes : []).filter(valida).map((l) => {
      const x = v2.get(l.id); return x && x.hash === l.hash ? { ...x, pasta: "v2/" } : l;
    });
  },
  // uma imagem de v2/img: "ELI1" + nonce (12 bytes) + imagem cifrada; o id entra nos dados autenticados
  async imagem(id, texto) {
    if (!ID_IMG.test(id)) throw new Error("imagem de lote com id inválido");
    const r = await fetch(`lotes/v2/img/${id}.bin`);   // o conteúdo de um id nunca muda: o cache do navegador vale
    if (!r.ok) throw new Error(`não foi possível baixar uma imagem do lote (HTTP ${r.status})`);
    const b = new Uint8Array(await r.arrayBuffer()), enc = new TextEncoder(), mag = enc.encode(LOTES_IMG);
    if (b.length < 32 || mag.some((x, i) => b[i] !== x)) throw new Error("arquivo de imagem de lote inválido");
    let claro;
    try { claro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16), additionalData: enc.encode(LOTES_IMG + id) },
      await this.chave(texto), b.slice(16))); }
    catch { throw new Error("a chave dos lotes não abre uma imagem do lote"); }
    return claro;
  },
  // grava uma imagem de v2 (comprimida, como na importação) com o id, para não baixá-la de novo; nomes: todos os
  // nomes com esse conteúdo (a mesma imagem citada com dois nomes é baixada uma vez só)
  async guardarImagem(nomes, id, texto, sincronizar) {
    const b = await this.imagem(id, texto), blob = await comprimirImagem(new Blob([b], { type: tipoImagem(b, nomes[0]) }));
    for (const nome of nomes) await Cartoes.guardarMidia(nome, blob, sincronizar, id);
  },
  // imagens de um lote v2 que este aparelho não tem com o mesmo id ({nome: [id, bytes]} -> [[id, [nomes]], ...])
  async imagensFaltando(mapa, soAsQueExistem = false) {
    const porId = new Map();
    for (const [nome, v] of Object.entries(mapa || {})) {
      const id = Array.isArray(v) ? v[0] : v;
      if (!ID_IMG.test(String(id))) continue;
      const m = await BancoCartoes.ler("midia", nome).catch(() => null);
      if ((m && m.lote === id) || (soAsQueExistem && !m)) continue;
      (porId.get(id) || porId.set(id, []).get(id)).push(nome);
    }
    return [...porId];
  },
  pendentes(lista, feitos) { return lista.filter((l) => (feitos || {})[l.id] !== l.hash); },
  // Nota: id fixo pelo GUID do lote. Reenviar um lote corrigido troca o texto e mantém o agendamento e as respostas.
  // O que é do usuário não se perde: "Minhas anotações" (cartão do Claude) nunca é trocado; frente e verso editados
  // no app ficam como ele deixou, e a versão nova do Claude fica guardada em loteNovo (o editor oferece usar);
  // nota apagada por ele não volta. Cartão ocultado como mal feito volta quando o Claude manda uma versão diferente.
  notasDoLote(d, agora = Date.now()) {
    const ids = new Set(), r = { notas: [], sairam: [], novas: 0, editadas: 0, corrigidas: 0, apagadasVoce: 0 };
    (d.notas || []).filter((n) => n && n.guid && n.frente).forEach((n, i) => {
      const id = "g_" + String(n.guid).replace(/[^\w.-]/g, "_"), ex = Cartoes.notas.get(id);
      ids.add(id);
      if (ex && ex.apagada && !ex.apagadaPeloLote) { r.apagadasVoce++; return; }
      const frente = String(n.frente), verso = String(n.verso || ""), h = hashTexto(frente, verso);
      const modelo = n.modelo === "claude" ? "m_claude" : n.modelo === "omissao" || (n.modelo !== "basico" && numerosOmissao(frente).length > 0) ? "m_omissao" : "m_basico";
      const anot = ex && ex.modelo === "m_claude" ? (ex.campos || [])[2] || "" : "";
      const editada = !!(ex && !ex.apagada && ex.loteHash && hashConteudo(ex) !== ex.loteHash);
      const nota = { ...(ex || {}), id, baralho: String(n.baralho || d.titulo || "Lotes do Claude"), tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
        criadaEm: ex ? ex.criadaEm : agora + i, origem: "lote:" + d.id, base: ex ? ex.base || {} : {}, apagada: false };
      // ordem do curso mandada pelo lote (vale também para nota que já existia; sem posição no lote, fica a anterior)
      const pos = n.posicao === null || n.posicao === undefined || n.posicao === "" ? NaN : Number(n.posicao);
      if (Number.isFinite(pos)) nota.posicao = pos; else if (ex && ex.posicao !== undefined) nota.posicao = ex.posicao; else delete nota.posicao;
      delete nota.apagadaPeloLote;
      if (editada) {
        // fica o texto do usuário; a versão nova do Claude (se mudou) fica à disposição no editor
        if (h !== ex.loteHash) nota.loteNovo = { frente, verso, hash: h, em: agora }; else delete nota.loteNovo;
        if (modelo === "m_claude" && ex.modelo !== "m_claude") { nota.modelo = "m_claude"; nota.campos = [...(ex.campos || []).slice(0, 2), ""]; }
        r.editadas++;
      } else {
        nota.modelo = modelo;
        nota.campos = modelo === "m_claude" ? [frente, verso, anot] : [frente, verso];
        nota.loteHash = h; delete nota.loteNovo;
      }
      const fb = ex && ex.feedback;
      if (fb && fb.nota === "ruim" && fb.ocultar && !fb.corrigido && !editada && fb.hash && fb.hash !== h) {
        nota.feedback = { ...fb, corrigido: agora };
        nota.base = baseOculta(nota, Cartoes.modelos.get(nota.modelo) || MODELOS_APP[nota.modelo], false);
        r.corrigidas++;
      }
      if (!ex || ex.apagada) r.novas++;
      r.notas.push(nota);
    });
    // nota que saiu do lote é apagada, a menos que o usuário tenha mexido nela (texto ou anotações)
    r.sairam = [...Cartoes.notas.values()].filter((n) => n.origem === "lote:" + d.id && !ids.has(n.id) && !n.apagada
      && !(n.loteHash && hashConteudo(n) !== n.loteHash) && !(n.modelo === "m_claude" && (n.campos || [])[2]))
      .map((n) => ({ ...n, apagada: true, apagadaPeloLote: true }));
    return r;
  },
  async importar(meta, texto, progresso = (_m) => {}) {
    progresso(`Baixando ${meta.titulo || meta.id}…`);
    const d = await this.baixar((meta.pasta || "") + meta.arquivo, texto);
    if (!d || d.formato !== "lote-estudos" || d.id !== meta.id) throw new Error(`o arquivo do lote ${meta.id} não confere com o índice`);
    let imagens = 0, imagensIguais = 0;
    if (d.versao === 2) {
      // v2: só as imagens que este aparelho não tem com o mesmo id, 4 de cada vez
      const alvo = await this.imagensFaltando(d.imagens);
      imagens = alvo.reduce((s, [, nomes]) => s + nomes.length, 0);
      imagensIguais = Object.keys(d.imagens || {}).length - imagens;
      let i = 0, feitas = 0;
      const trabalhar = async () => { while (i < alvo.length) { const [id, nomes] = alvo[i++]; await this.guardarImagem(nomes, id, texto, true);
        if (++feitas % 5 === 0) progresso(`${meta.titulo || meta.id}: imagens ${feitas} de ${alvo.length}…`); } };
      await Promise.all(Array.from({ length: Math.min(4, alvo.length) }, trabalhar));
    } else {
      const nomes = Object.keys(d.midia || {});
      for (let i = 0; i < nomes.length; i++) {
        if (i % 5 === 0) progresso(`Imagens ${i + 1} de ${nomes.length}…`);
        const bin = Uint8Array.from(atob(d.midia[nomes[i]]), (ch) => ch.charCodeAt(0));
        await Cartoes.guardarMidia(nomes[i], await comprimirImagem(new Blob([bin], { type: tipoImagem(bin, nomes[i]) })));
      }
      imagens = nomes.length;
    }
    const { notas, sairam, novas, editadas, corrigidas, apagadasVoce } = this.notasDoLote(d);
    for (let i = 0; i < notas.length; i += 500) {
      progresso(`Gravando notas ${Math.min(i + 500, notas.length)} de ${notas.length}…`);
      await Cartoes.salvarNotas(notas.slice(i, i + 500), true, false);
    }
    if (sairam.length) await Cartoes.salvarNotas(sairam, true, false);
    Cartoes._emit();
    return { notas: notas.length, novas, atualizadas: notas.length - novas, removidas: sairam.length, imagens, imagensIguais,
      editadas, corrigidas, apagadasVoce };
  },
  // Lotes já importados nesta conta (em qualquer aparelho): as imagens deste aparelho passam a ser as do lote v2, com
  // o id. Vale para as que vieram de uma importação anterior à 3.0 ou da nuvem (sem id) e para as corrigidas numa
  // importação feita em outro aparelho (id antigo). Uma vez por versão de cada lote, em segundo plano, fora dos dados
  // móveis; a imagem que falta neste aparelho continua vindo quando o cartão aparece.
  _conferindo: false,
  async conferirImagens(texto, feitos, lista = null) {
    if (this._conferindo || !texto || !navigator.onLine || dadosMoveis()) return null;
    this._conferindo = true;
    const r = { lotes: 0, baixadas: 0 };
    try {
      const vistos = { ...((await BancoCartoes.ler("meta", "lotesConferidos").catch(() => null)) || {}) };
      // tudo conferido nesta versão dos lotes: nem baixa o índice
      if (Object.entries(feitos || {}).every(([id, h]) => vistos[id] === h)) return r;
      lista = lista || await this.indice(texto);
      // lote que saiu do índice não tem o que conferir
      let saiu = false;
      Object.entries(feitos || {}).forEach(([id, h]) => { if (!lista.some((l) => l.id === id) && vistos[id] !== h) { vistos[id] = h; saiu = true; } });
      if (saiu) await BancoCartoes.gravar("meta", [["lotesConferidos", vistos]]);
      for (const l of lista) {
        if (!l.pasta || (feitos || {})[l.id] !== l.hash || vistos[l.id] === l.hash) continue;
        const d = await this.baixar(l.pasta + l.arquivo, texto);
        if (!d || d.versao !== 2 || d.id !== l.id) continue;
        for (const [id, nomes] of await this.imagensFaltando(d.imagens, true)) {
          if (dadosMoveis() || !navigator.onLine) return r;
          await this.guardarImagem(nomes, id, texto, false); r.baixadas++;
          await new Promise((ok) => setTimeout(ok, 20));   // sem travar a tela durante o estudo
        }
        vistos[l.id] = l.hash; r.lotes++;
        await BancoCartoes.gravar("meta", [["lotesConferidos", vistos]]);
      }
      return r;
    } catch { return r; }
    finally { this._conferindo = false; }
  },
};
