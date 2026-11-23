/* Leitor da coleção do Anki no próprio aparelho (sem AnkiConnect).
   Lê: collection.anki2 da pasta do AnkiDroid (inclusive alterações ainda no arquivo -wal),
       exportações .colpkg / .apkg (formato atual, comprimido com zstd, e o antigo) e backups do AnkiDroid.
   Produz, por aula associada, as mesmas contagens que o AnkiConnect: total, vencidos (is:due) e
   revisados no período (rated:N). Só lê: nunca grava nada na coleção.
   Carregado sob demanda pelo app (window.AnkiLeitor); também roda no Node, para os testes. */
(function (raiz) {
  "use strict";

  /* ======================= zstd (RFC 8878), só descompressão ======================= */
  const LL_BASE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 40, 48, 64, 128, 256, 512,
    1024, 2048, 4096, 8192, 16384, 32768, 65536];
  const LL_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  const ML_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32,
    33, 34, 35, 37, 39, 41, 43, 47, 51, 59, 67, 83, 99, 131, 259, 515, 1027, 2051, 4099, 8195, 16387, 32771, 65539];
  const ML_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2,
    3, 3, 4, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  const LL_PADRAO = [4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 1, 1, 1, 1, 1, -1, -1, -1, -1];
  const ML_PADRAO = [1, 4, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1];
  const OF_PADRAO = [1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1];
  const erroZ = (m) => { throw new Error("zstd: " + m); };
  const bitAlto = (v) => 31 - Math.clz32(v);
  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  // limites: bloco do formato (128 KB) e saída total (1 GiB, bem acima de qualquer coleção sem mídia)
  const BLOCO_MAX = 128 * 1024, SAIDA_MAX = 1 << 30;

  // fluxo de bits lido de trás para frente (literais Huffman e sequências)
  class BitsReverso {
    constructor(buf, ini, fim) {
      this.buf = buf; this.ini = ini;
      const ult = buf[fim - 1];
      if (!ult) erroZ("fluxo sem marcador final");
      this.pos = (fim - 1 - ini) * 8 + bitAlto(ult);   // bits válidos a partir de ini
    }
    ler(n) {
      if (n === 0) return 0;
      this.pos -= n;
      return this.espiar(this.pos, n);
    }
    espiar(p, n) {   // n bits a partir da posição p (bits abaixo de 0 valem 0)
      let v = 0;
      for (let k = n - 1; k >= 0; k--) {
        const b = p + k;
        v = v * 2 + (b < 0 ? 0 : (this.buf[this.ini + (b >> 3)] >> (b & 7)) & 1);
      }
      return v;
    }
    olhar(n) { return this.espiar(this.pos - n, n); }
    gastar(n) { this.pos -= n; }
  }

  // leitura direta (para cabeçalhos FSE): bits do menos significativo para o mais significativo
  function lerContagensFSE(buf, ini, simbMax, precisaoMax) {
    let p = ini * 8;
    const bit = () => { const v = (buf[p >> 3] >> (p & 7)) & 1; p++; return v; };
    const ler = (n) => { let v = 0; for (let k = 0; k < n; k++) v |= bit() << k; return v; };
    const olhar = (n) => { const s = p; const v = ler(n); p = s; return v; };
    const precisao = ler(4) + 5;
    if (precisao > precisaoMax) erroZ("precisão FSE inválida");
    let restante = (1 << precisao) + 1, limiar = 1 << precisao, nBits = precisao + 1, simb = 0;
    const norm = [];
    while (restante > 1 && simb <= simbMax) {
      const max = 2 * limiar - 1 - restante;
      let cont;
      const baixo = olhar(nBits - 1);
      if (baixo < max) { cont = baixo; p += nBits - 1; }
      else { cont = olhar(nBits); p += nBits; if (cont >= limiar) cont -= max; }
      cont--;
      restante -= Math.abs(cont);
      norm[simb++] = cont;
      if (cont === 0) {   // zeros repetidos
        let rep;
        do { rep = ler(2); for (let k = 0; k < rep; k++) norm[simb++] = 0; } while (rep === 3);
      }
      while (restante < limiar) { nBits--; limiar >>= 1; }
    }
    if (restante !== 1 || simb > simbMax + 1) erroZ("tabela FSE corrompida");
    return { norm, precisao, fim: (p + 7) >> 3 };
  }

  function tabelaFSE(norm, precisao) {
    const tam = 1 << precisao, simb = new Uint8Array(tam), nb = new Uint8Array(tam), base = new Uint16Array(tam);
    const prox = []; let alto = tam - 1;
    norm.forEach((c, s) => { if (c === -1) { simb[alto--] = s; prox[s] = 1; } else prox[s] = c; });
    const passo = (tam >> 1) + (tam >> 3) + 3, mascara = tam - 1;
    let pos = 0;
    norm.forEach((c, s) => { for (let i = 0; i < c; i++) { simb[pos] = s; do { pos = (pos + passo) & mascara; } while (pos > alto); } });
    if (pos !== 0) erroZ("distribuição FSE inválida");
    for (let u = 0; u < tam; u++) {
      const s = simb[u], n = prox[s]++;
      nb[u] = precisao - bitAlto(n); base[u] = (n << nb[u]) - tam;
    }
    return { simb, nb, base, precisao };
  }
  const tabelaRLE = (s) => ({ simb: Uint8Array.of(s), nb: Uint8Array.of(0), base: Uint16Array.of(0), precisao: 0 });
  const PADRAO = { ll: tabelaFSE(LL_PADRAO, 6), ml: tabelaFSE(ML_PADRAO, 6), of: tabelaFSE(OF_PADRAO, 5) };

  // pesos da árvore de Huffman (cabeçalho dos literais)
  function lerHuffman(buf, ini) {
    const cab = buf[ini]; let pesos = [], fim;
    if (cab >= 128) {
      const n = cab - 127; fim = ini + 1 + ((n + 1) >> 1);
      for (let i = 0; i < n; i++) { const b = buf[ini + 1 + (i >> 1)]; pesos.push(i & 1 ? b & 15 : b >> 4); }
    } else {
      fim = ini + 1 + cab;
      const { norm, precisao, fim: f } = lerContagensFSE(buf, ini + 1, 255, 6);
      const t = tabelaFSE(norm, precisao), r = new BitsReverso(buf, f, fim);
      let e1 = r.ler(precisao), e2 = r.ler(precisao);
      const dec = (e) => { const s = t.simb[e]; return [s, t.base[e] + r.ler(t.nb[e])]; };
      while (true) {
        let s; [s, e1] = dec(e1); pesos.push(s);
        if (r.pos < 0) { pesos.push(t.simb[e2]); break; }
        [s, e2] = dec(e2); pesos.push(s);
        if (r.pos < 0) { pesos.push(t.simb[e1]); break; }
        if (pesos.length > 255) erroZ("pesos de Huffman demais");
      }
    }
    let total = 0; pesos.forEach((w) => { if (w) total += 1 << (w - 1); });
    if (!total) erroZ("árvore de Huffman vazia");
    const maxBits = bitAlto(total) + 1, falta = (1 << maxBits) - total;
    if (maxBits > 11) erroZ("árvore de Huffman profunda demais");
    if (falta & (falta - 1)) erroZ("árvore de Huffman incompleta");
    pesos.push(bitAlto(falta) + 1);
    const cont = new Array(maxBits + 2).fill(0); pesos.forEach((w) => { if (w) cont[w]++; });
    const ini2 = []; let acc = 0;
    for (let w = 1; w <= maxBits; w++) { ini2[w] = acc; acc += cont[w] << (w - 1); }
    const simb = new Uint8Array(1 << maxBits), nb = new Uint8Array(1 << maxBits);
    pesos.forEach((w, s) => { if (!w) return; const len = 1 << (w - 1);
      for (let u = ini2[w]; u < ini2[w] + len; u++) { simb[u] = s; nb[u] = maxBits + 1 - w; } ini2[w] += len; });
    return { tab: { simb, nb, maxBits }, fim };
  }
  function decodHuffman(tab, buf, ini, fim, out, o, n) {
    const r = new BitsReverso(buf, ini, fim), { simb, nb, maxBits } = tab;
    for (let i = 0; i < n; i++) { const v = r.olhar(maxBits); out[o + i] = simb[v]; r.gastar(nb[v]); }
    if (r.pos !== 0) erroZ("fluxo de Huffman com tamanho errado");
  }

  function descomprimirZstd(buf) {
    const fim = buf.length;
    let saida = null, n = 0;
    const garantir = (extra) => {
      if (n + extra <= saida.length) return;
      if (n + extra > SAIDA_MAX) erroZ("conteúdo grande demais para este aparelho");
      const s = new Uint8Array(Math.min(SAIDA_MAX, Math.max(saida.length * 2, n + extra))); s.set(saida.subarray(0, n)); saida = s;
    };
    // arquivo cortado (cópia incompleta, por exemplo): erro claro em vez de ler além do fim
    const precisa = (q, k) => { if (q + k > fim) erroZ("arquivo incompleto"); };
    let p = 0;
    while (p < fim) {
      precisa(p, 4);
      const magico = u32(buf, p);
      if ((magico & 0xFFFFFFF0) === 0x184D2A50) { precisa(p, 8); const t = u32(buf, p + 4); precisa(p + 8, t); p += 8 + t; continue; }
      if (magico !== 0xFD2FB528) erroZ("não é um quadro zstd");
      p += 4; precisa(p, 1);
      const desc = buf[p++], fcsFlag = desc >> 6, unico = (desc >> 5) & 1, soma = (desc >> 2) & 1, dictFlag = desc & 3;
      if (desc & 8) erroZ("bit reservado");
      if (!unico) p++;   // descritor da janela (a saída inteira fica em memória)
      const dictTam = [0, 1, 2, 4][dictFlag], fcsTam = [unico ? 1 : 0, 2, 4, 8][fcsFlag];
      precisa(p, dictTam + fcsTam);
      let dict = 0;
      for (let k = 0; k < dictTam; k++) dict |= buf[p + k] << (8 * k);
      if (dict) erroZ("dicionário não suportado");
      p += dictTam;
      let fcs = -1;
      if (fcsTam) { fcs = 0; for (let k = fcsTam - 1; k >= 0; k--) fcs = fcs * 256 + buf[p + k]; if (fcsTam === 2) fcs += 256; }
      if (fcs > SAIDA_MAX) erroZ("conteúdo grande demais para este aparelho");
      // tamanho conhecido: aloca exato (sem sobra); senão, cresce dobrando
      if (!saida) saida = new Uint8Array(fcs >= 0 ? fcs : Math.min(SAIDA_MAX, Math.max(1024, fim * 4)));
      else if (fcs > 0) garantir(fcs);
      p += fcsTam;
      const rep = [1, 4, 8]; let huff = null, tLL = null, tOF = null, tML = null;
      let ultimo = 0;
      while (!ultimo) {
        precisa(p, 3);
        const cab = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16); p += 3;
        ultimo = cab & 1; const tipo = (cab >> 1) & 3, tam = cab >> 3;
        if (tam > BLOCO_MAX) erroZ("bloco maior que o permitido");
        if (tipo === 0) { precisa(p, tam); garantir(tam); saida.set(buf.subarray(p, p + tam), n); n += tam; p += tam; }
        else if (tipo === 1) { precisa(p, 1); garantir(tam); saida.fill(buf[p], n, n + tam); n += tam; p += 1; }
        else if (tipo === 2) {
          precisa(p, tam);
          const fimBloco = p + tam;
          // ---- literais
          const l0 = buf[p], lTipo = l0 & 3, fmt = (l0 >> 2) & 3;
          let regen, comp = 0, q, quatro = false;
          if (lTipo < 2) {
            if (fmt === 0 || fmt === 2) { regen = l0 >> 3; q = p + 1; }
            else if (fmt === 1) { regen = (l0 >> 4) + (buf[p + 1] << 4); q = p + 2; }
            else { regen = (l0 >> 4) + (buf[p + 1] << 4) + (buf[p + 2] << 12); q = p + 3; }
          } else {
            const b = (k) => buf[p + k];
            if (fmt < 2) { const h = b(0) | (b(1) << 8) | (b(2) << 16); regen = (h >> 4) & 0x3FF; comp = (h >> 14) & 0x3FF; q = p + 3; quatro = fmt === 1; }
            else if (fmt === 2) { const h = (b(0) | (b(1) << 8) | (b(2) << 16) | (b(3) << 24)) >>> 0; regen = (h >>> 4) & 0x3FFF; comp = (h >>> 18) & 0x3FFF; q = p + 4; quatro = true; }
            else { const h = b(0) + b(1) * 256 + b(2) * 65536 + b(3) * 16777216 + b(4) * 4294967296; regen = Math.floor(h / 16) % 262144; comp = Math.floor(h / 4194304) % 262144; q = p + 5; quatro = true; }
          }
          if (regen > BLOCO_MAX) erroZ("literais maiores que o bloco");
          const lit = new Uint8Array(regen);
          if (lTipo === 0) { lit.set(buf.subarray(q, q + regen)); q += regen; }
          else if (lTipo === 1) { lit.fill(buf[q]); q += 1; }
          else {
            let ini = q;
            if (lTipo === 2) { const h = lerHuffman(buf, q); huff = h.tab; ini = h.fim; }
            else if (!huff) erroZ("literais sem árvore anterior");
            const fimLit = q + comp;
            if (!quatro) decodHuffman(huff, buf, ini, fimLit, lit, 0, regen);
            else {
              const s1 = buf[ini] | (buf[ini + 1] << 8), s2 = buf[ini + 2] | (buf[ini + 3] << 8), s3 = buf[ini + 4] | (buf[ini + 5] << 8);
              const a = ini + 6, seg = Math.floor((regen + 3) / 4);
              decodHuffman(huff, buf, a, a + s1, lit, 0, seg);
              decodHuffman(huff, buf, a + s1, a + s1 + s2, lit, seg, seg);
              decodHuffman(huff, buf, a + s1 + s2, a + s1 + s2 + s3, lit, 2 * seg, seg);
              decodHuffman(huff, buf, a + s1 + s2 + s3, fimLit, lit, 3 * seg, regen - 3 * seg);
            }
            q = fimLit;
          }
          // ---- sequências
          let nSeq = buf[q++];
          if (nSeq >= 128) { if (nSeq === 255) { nSeq = buf[q] + (buf[q + 1] << 8) + 0x7F00; q += 2; } else nSeq = ((nSeq - 128) << 8) + buf[q++]; }
          let li = 0;
          if (nSeq > 0) {
            const modos = buf[q++];
            const tabela = (modo, padrao, simbMax, precMax, anterior) => {
              if (modo === 0) return padrao;
              if (modo === 1) return tabelaRLE(buf[q++]);
              if (modo === 2) { const c = lerContagensFSE(buf, q, simbMax, precMax); q = c.fim; return tabelaFSE(c.norm, c.precisao); }
              if (!anterior) erroZ("tabela repetida sem anterior");
              return anterior;
            };
            tLL = tabela(modos >> 6, PADRAO.ll, 35, 9, tLL);
            tOF = tabela((modos >> 4) & 3, PADRAO.of, 31, 8, tOF);
            tML = tabela((modos >> 2) & 3, PADRAO.ml, 52, 9, tML);
            const r = new BitsReverso(buf, q, fimBloco);
            let eLL = r.ler(tLL.precisao), eOF = r.ler(tOF.precisao), eML = r.ler(tML.precisao);
            for (let s = 0; s < nSeq; s++) {
              const cOF = tOF.simb[eOF], cML = tML.simb[eML], cLL = tLL.simb[eLL];
              if (cOF > 31 || cML > 52 || cLL > 35) erroZ("código de sequência inválido");
              let ofv = cOF ? (2 ** cOF) + r.ler(cOF) : 1;
              const ml = ML_BASE[cML] + r.ler(ML_BITS[cML]);
              const ll = LL_BASE[cLL] + r.ler(LL_BITS[cLL]);
              let desl;
              if (ofv > 3) { desl = ofv - 3; rep[2] = rep[1]; rep[1] = rep[0]; rep[0] = desl; }
              else {
                let idx = ofv - 1; if (ll === 0) idx++;
                if (idx === 0) desl = rep[0];
                else { desl = idx < 3 ? rep[idx] : rep[0] - 1; if (idx > 1) rep[2] = rep[1]; rep[1] = rep[0]; rep[0] = desl; }
              }
              if (s < nSeq - 1) {
                eLL = tLL.base[eLL] + r.ler(tLL.nb[eLL]);
                eML = tML.base[eML] + r.ler(tML.nb[eML]);
                eOF = tOF.base[eOF] + r.ler(tOF.nb[eOF]);
              }
              if (li + ll > lit.length) erroZ("literais insuficientes");
              garantir(ll + ml);
              saida.set(lit.subarray(li, li + ll), n); n += ll; li += ll;
              if (desl > n || desl === 0) erroZ("deslocamento fora da janela");
              if (desl >= ml) { saida.copyWithin(n, n - desl, n - desl + ml); n += ml; }
              else for (let k = 0; k < ml; k++, n++) saida[n] = saida[n - desl];
            }
            if (r.pos !== 0) erroZ("fluxo de sequências com tamanho errado");
          }
          garantir(lit.length - li); saida.set(lit.subarray(li), n); n += lit.length - li;
          p = fimBloco;
        } else erroZ("tipo de bloco reservado");
      }
      if (soma) { precisa(p, 4); p += 4; }   // soma de verificação do quadro (não conferida)
    }
    if (!saida) return new Uint8Array(0);
    // devolve sem copiar (a cópia dobraria o pico de memória com coleções grandes)
    return n === saida.length ? saida : saida.subarray(0, n);
  }

  /* ======================= ZIP (.colpkg / .apkg) ======================= */
  function listarZip(b) {
    let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("Arquivo não reconhecido (não é um pacote do Anki).");
    let n = u16(b, e + 10), p = u32(b, e + 16);
    if (p === 0xFFFFFFFF || n === 0xFFFF) {   // ZIP64
      const l = e - 20; if (u32(b, l) !== 0x07064b50) throw new Error("ZIP64 inválido");
      const z = Number(u32(b, l + 8)) + u32(b, l + 12) * 4294967296;
      n = Number(u32(b, z + 32)); p = u32(b, z + 48) + u32(b, z + 52) * 4294967296;
    }
    const itens = {};
    for (let k = 0; k < n; k++) {
      if (u32(b, p) !== 0x02014b50) throw new Error("ZIP corrompido");
      const metodo = u16(b, p + 10); let comp = u32(b, p + 20), tam = u32(b, p + 24);
      const ln = u16(b, p + 28), lx = u16(b, p + 30), lc = u16(b, p + 32); let local = u32(b, p + 42);
      const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + ln));
      let x = p + 46 + ln;   // campo extra ZIP64 (tamanhos/offset grandes)
      while (x < p + 46 + ln + lx) {
        const id = u16(b, x), sz = u16(b, x + 2); let y = x + 4;
        if (id === 1) {
          if (tam === 0xFFFFFFFF) { tam = u32(b, y) + u32(b, y + 4) * 4294967296; y += 8; }
          if (comp === 0xFFFFFFFF) { comp = u32(b, y) + u32(b, y + 4) * 4294967296; y += 8; }
          if (local === 0xFFFFFFFF) { local = u32(b, y) + u32(b, y + 4) * 4294967296; }
        }
        x += 4 + sz;
      }
      itens[nome] = { metodo, comp, tam, local };
      p += 46 + ln + lx + lc;
    }
    return itens;
  }
  async function extrairZip(b, item, inflar) {
    const l = item.local;
    if (u32(b, l) !== 0x04034b50) throw new Error("ZIP corrompido");
    const ini = l + 30 + u16(b, l + 26) + u16(b, l + 28), dados = b.subarray(ini, ini + item.comp);
    if (item.metodo === 0) return dados;
    if (item.metodo === 8) return inflar(dados);
    throw new Error("Compressão do pacote não suportada (" + item.metodo + ").");
  }

  /* ======================= SQLite com WAL ======================= */
  // Junta as páginas confirmadas do arquivo -wal ao banco (como o SQLite faria num checkpoint) e
  // marca o banco como "sem WAL", para abrir em memória. Quadros de gerações antigas são ignorados.
  // Altera o buffer recebido (cópia em memória do arquivo; o arquivo em si nunca é gravado).
  function aplicarWal(db, wal) {
    if (!wal || wal.length < 32) return db;
    const mag = u32be(wal, 0);
    if (mag !== 0x377f0682 && mag !== 0x377f0683) return db;
    const big = mag === 0x377f0683, tamPag = u32be(wal, 8) || 65536;
    const sal1 = u32be(wal, 16), sal2 = u32be(wal, 20);
    let s0 = 0, s1 = 0;
    const somar = (b, ini, fim) => {
      for (let i = ini; i < fim; i += 8) {
        const a = big ? u32be(b, i) : u32(b, i), c = big ? u32be(b, i + 4) : u32(b, i + 4);
        s0 = (s0 + a + s1) >>> 0; s1 = (s1 + c + s0) >>> 0;
      }
    };
    somar(wal, 0, 24);
    if (s0 !== u32be(wal, 24) || s1 !== u32be(wal, 28)) return db;   // cabeçalho inválido: ignora o WAL
    const paginas = new Map(); let pendentes = new Map(), tamBanco = 0;
    for (let p = 32; p + 24 + tamPag <= wal.length; p += 24 + tamPag) {
      if (u32be(wal, p + 8) !== sal1 || u32be(wal, p + 12) !== sal2) break;
      somar(wal, p, p + 8); somar(wal, p + 24, p + 24 + tamPag);
      if (s0 !== u32be(wal, p + 16) || s1 !== u32be(wal, p + 20)) break;
      pendentes.set(u32be(wal, p), p + 24);
      const commit = u32be(wal, p + 4);
      if (commit) { pendentes.forEach((v, k) => paginas.set(k, v)); pendentes = new Map(); tamBanco = commit; }
    }
    if (!paginas.size) return db;
    const tam = tamBanco * tamPag;
    let out;
    if (tam <= db.length) out = db.subarray(0, tam);
    else { out = new Uint8Array(tam); out.set(db); }
    paginas.forEach((ini, pg) => { if (pg <= tamBanco) out.set(wal.subarray(ini, ini + tamPag), (pg - 1) * tamPag); });
    out[18] = 1; out[19] = 1;
    return out;
  }
  function u32be(b, i) { return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; }
  const ehSqlite = (b) => b.length > 100 && new TextDecoder().decode(b.subarray(0, 15)) === "SQLite format 3";

  /* ======================= Coleção ======================= */
  // arquivos: { principal: Uint8Array, wal?: Uint8Array }. Aceita banco SQLite, pacote .colpkg/.apkg ou zstd.
  // Os buffers recebidos podem ser alterados e são soltos (arquivos.principal/wal = null) depois de abertos,
  // para a memória ser liberada antes das contagens (coleções grandes em tablets).
  async function abrir(SQL, arquivos, inflar) {
    let b = arquivos.principal, origem;
    if (b[0] === 0x50 && b[1] === 0x4b) {
      const itens = listarZip(b);
      // o pacote atual traz um "collection.anki2" falso (aviso para versões antigas): o verdadeiro é o anki21b
      const nome = ["collection.anki21b", "collection.anki21", "collection.anki2"].find((n) => itens[n]);
      if (!nome) throw new Error("O pacote não contém uma coleção do Anki.");
      b = await extrairZip(b, itens[nome], inflar); origem = nome;
      if (nome.endsWith("b")) b = descomprimirZstd(b);
    } else if (u32(b, 0) === 0xFD2FB528) { b = descomprimirZstd(b); origem = "zstd"; }
    else origem = "sqlite";
    if (!ehSqlite(b)) throw new Error("Arquivo não reconhecido como coleção do Anki.");
    if (b[18] === 2 || b[19] === 2) b = aplicarWal(b, arquivos.wal);
    if (b[18] === 2 || b[19] === 2) { b[18] = 1; b[19] = 1; }   // sem WAL disponível: lê o banco principal
    const db = new SQL.Database(b);
    arquivos.principal = null; arquivos.wal = null; b = null;
    try { db.exec("PRAGMA query_only = 1"); return { db, origem }; }
    catch (e) { db.close(); throw e; }
  }

  const todas = (db, sql, params) => {
    const st = db.prepare(sql); const out = [];
    try { if (params) st.bind(params); while (st.step()) out.push(st.get()); } finally { st.free(); }
    return out;
  };
  const tabelas = (db) => new Set(todas(db, "SELECT name FROM sqlite_master WHERE type='table'").map((r) => r[0]));

  function baralhosDaColecao(col) {
    const db = col.db, t = tabelas(db), lista = [];
    if (t.has("decks")) {
      // esquema atual: nome com \x1f como separador; kind (protobuf): campo 2 = baralho filtrado
      todas(db, "SELECT id, name, kind FROM decks").forEach(([id, nome, kind]) => {
        const filtrado = kind && kind.length && (kind[0] >> 3) === 2;
        lista.push({ id: Number(id), nome: String(nome).split("\x1f").join("::"), filtrado: !!filtrado });
      });
    } else {
      const js = JSON.parse(todas(db, "SELECT decks FROM col")[0][0] || "{}");
      Object.values(js).forEach((d) => lista.push({ id: Number(d.id), nome: d.name, filtrado: !!d.dyn }));
    }
    return lista;
  }
  // só baralhos-folha (sem subbaralhos) e não filtrados, como na associação pelo AnkiConnect
  function nomesFolha(col) {
    const l = baralhosDaColecao(col).filter((d) => !d.filtrado), nomes = l.map((d) => d.nome);
    return nomes.filter((n) => n !== "Default" && !nomes.some((m) => m.startsWith(n + "::"))).sort();
  }

  function configuracao(db) {
    const t = tabelas(db), cfg = {};
    if (t.has("config")) todas(db, "SELECT KEY, val FROM config").forEach(([k, v]) => {
      try { cfg[k] = JSON.parse(typeof v === "string" ? v : new TextDecoder().decode(v)); } catch {}
    });
    else { try { Object.assign(cfg, JSON.parse(todas(db, "SELECT conf FROM col")[0][0] || "{}")); } catch {} }
    return cfg;
  }

  // Dia do Anki ("hoje", em dias desde a criação da coleção) e limites para is:due e rated:N,
  // como o Anki calcula (rslib, scheduler/timing.rs):
  //  - com creationOffset (tratamento de fuso atual, o padrão): data local de hoje − data local da criação,
  //    em datas do calendário, menos 1 enquanto a hora de virada de hoje não passou;
  //  - sem creationOffset (v2 antigo): dias completos desde a data de criação na hora de virada;
  //  - agendador v1 (schedVer 1): dias completos desde crt.
  // O fuso atual é o deste aparelho (o mesmo que o AnkiDroid usa).
  function tempoAnki(db, agoraMs) {
    const crt = Number(todas(db, "SELECT crt FROM col")[0][0]);
    const cfg = configuracao(db), virada = Number.isFinite(cfg.rollover) ? Math.min(23, Math.max(0, cfg.rollover)) : 4;
    const agora = Math.floor(agoraMs / 1000), off = new Date(agoraMs).getTimezoneOffset();   // minutos a oeste de UTC
    const aprender = Number.isFinite(cfg.collapseTime) ? cfg.collapseTime : 1200;
    const base = { corteAprender: agora + aprender, agora };
    const data = (ts, offOeste) => Math.floor((ts - offOeste * 60) / 86400);   // data local, em dias desde 1970
    if (cfg.schedVer === 1) {
      const hoje = Math.floor((agora - crt) / 86400);
      return { ...base, hoje, proximoDia: crt + (hoje + 1) * 86400 };
    }
    if (Number.isFinite(cfg.creationOffset)) {
      const viradaHoje = data(agora, off) * 86400 + off * 60 + virada * 3600, passou = agora >= viradaHoje;
      const hoje = Math.max(0, data(agora, off) - data(crt, cfg.creationOffset) - (passou ? 0 : 1));
      return { ...base, hoje, proximoDia: passou ? viradaHoje + 86400 : viradaHoje };
    }
    const crtNaVirada = data(crt, off) * 86400 + off * 60 + virada * 3600;
    const hoje = Math.trunc((agora - crtNaVirada) / 86400);
    let proximoDia = crtNaVirada + (hoje + 1) * 86400;
    if (proximoDia < agora) proximoDia += 86400;
    return { ...base, hoje, proximoDia };
  }

  // Vencimento efetivo: um cartão levado a um baralho filtrado e ainda não respondido lá fica com due negativo
  // (a posição no filtrado) e o vencimento verdadeiro em odue; depois de respondido, due volta a valer.
  const VENC = "(CASE WHEN c.odid != 0 AND c.odue != 0 AND c.due < 0 THEN c.odue ELSE c.due END)";
  // mapa: { idDaAula: [nomes de baralho] }. diasSemana: como rated:N (N dias contando hoje).
  // Duas consultas para a coleção inteira, agrupadas por baralho (atual e de origem); a soma por aula é feita aqui.
  // Aula cujos baralhos não existem no arquivo fica de fora do resultado (não vira zero).
  function contar(col, mapa, diasSemana, agoraMs) {
    const db = col.db, decks = baralhosDaColecao(col), t = tempoAnki(db, agoraMs);
    const corteRev = (t.proximoDia - 86400 * Math.max(1, diasSemana)) * 1000;
    const grupos = new Map(), chave = (d, o) => d + ":" + o;
    todas(db, `SELECT c.did, c.odid, count(), coalesce(sum(CASE WHEN (c.queue IN (2,3) AND ${VENC} <= ?) OR (c.queue IN (1,4) AND ${VENC} <= ?) THEN 1 ELSE 0 END), 0) FROM cards c GROUP BY c.did, c.odid`,
      [t.hoje, t.corteAprender]).forEach(([d, o, total, pend]) => grupos.set(chave(d, o), { d: Number(d), o: Number(o), total: Number(total), pend: Number(pend), rev: 0 }));
    todas(db, "SELECT c.did, c.odid, count(DISTINCT r.cid) FROM revlog r JOIN cards c ON c.id = r.cid WHERE r.id > ? AND r.ease > 0 GROUP BY c.did, c.odid",
      [corteRev]).forEach(([d, o, rev]) => { const g = grupos.get(chave(d, o)); if (g) g.rev = Number(rev); });
    const nomesMin = decks.map((d) => ({ id: d.id, nome: d.nome.toLowerCase() }));   // deck: do Anki não diferencia maiúsculas
    const out = {};
    Object.keys(mapa).forEach((id) => {
      const alvos = (mapa[id] || []).map((n) => String(n).toLowerCase()); if (!alvos.length) return;
      const ids = new Set(nomesMin.filter((d) => alvos.some((n) => d.nome === n || d.nome.startsWith(n + "::"))).map((d) => d.id));
      if (!ids.size) return;
      const r = { total: 0, pend: 0, rev: 0, em: agoraMs };
      grupos.forEach((g) => { if (ids.has(g.d) || (g.o !== 0 && ids.has(g.o))) { r.total += g.total; r.pend += g.pend; r.rev += g.rev; } });
      out[id] = r;
    });
    return out;
  }
  // exportação sem agendamento (pacote de baralho sem histórico): todos os cartões aparecem como novos
  const temAgendamento = (col) => Number(todas(col.db, "SELECT EXISTS(SELECT 1 FROM revlog) OR EXISTS(SELECT 1 FROM cards WHERE queue != 0)")[0][0]) === 1;

  const API = { descomprimirZstd, listarZip, extrairZip, aplicarWal, abrir, baralhosDaColecao, nomesFolha, tempoAnki, contar, temAgendamento };
  raiz.AnkiLeitor = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof globalThis !== "undefined" ? globalThis : this);
