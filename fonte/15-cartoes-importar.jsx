/* ---------- importação da coleção do Anki (.colpkg/.apkg) ---------- */
// protobuf mínimo: campo -> lista de valores (varint como número, bytes como Uint8Array)
function lerProto(b) {
  const out = {}; let i = 0;
  const varint = () => { let r = 0, m = 1, x; do { x = b[i++]; r += (x & 0x7f) * m; m *= 128; } while (x & 0x80); return r; };
  while (i < b.length) {
    const k = varint(), campo = Math.floor(k / 8), tipo = k & 7; let v;
    if (tipo === 0) v = varint();
    else if (tipo === 2) { const n = varint(); v = b.subarray(i, i + n); i += n; }
    else if (tipo === 1) { v = b.subarray(i, i + 8); i += 8; }
    else if (tipo === 5) { v = b.subarray(i, i + 4); i += 4; }
    else break;
    (out[campo] || (out[campo] = [])).push(v);
  }
  return out;
}
const texto8 = (v) => (v ? new TextDecoder().decode(v) : "");
async function importarAnki(arquivo, progresso = (_msg) => {}) {
  progresso("Abrindo o pacote…");
  const { SQL, L } = await AnkiLocal.carregar();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const ehZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const itens = ehZip ? L.listarZip(bytes) : null;
  const { db } = await L.abrir(SQL, { principal: ehZip ? bytes : bytes.slice() }, (b) => AnkiLocal.inflar(b));
  const todas = (sql) => { const st = db.prepare(sql), out = []; try { while (st.step()) out.push(st.get()); } finally { st.free(); } return out; };
  try {
    const tabelas = new Set(todas("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r[0]));
    const crt = Number(todas("SELECT crt FROM col")[0][0]) * 1000;
    progresso("Lendo tipos de nota…");
    const modelos = new Map();
    if (tabelas.has("notetypes")) {
      todas("SELECT id, name, config FROM notetypes").forEach(([id, nome, conf]) => {
        const p = lerProto(conf || new Uint8Array());
        modelos.set(String(id), { id: "a" + id, nome: String(nome), tipo: Number((p[1] || [0])[0]) === 1 ? 1 : 0, css: texto8((p[3] || [])[0]), campos: [], modelos: [] });
      });
      todas("SELECT ntid, ord, name FROM fields ORDER BY ntid, ord").forEach(([nt, ord, nome]) => { const m = modelos.get(String(nt)); if (m) m.campos[ord] = String(nome); });
      todas("SELECT ntid, ord, name, config FROM templates ORDER BY ntid, ord").forEach(([nt, ord, nome, conf]) => {
        const m = modelos.get(String(nt)), p = lerProto(conf || new Uint8Array());
        if (m) m.modelos[ord] = { nome: String(nome), frente: texto8((p[1] || [])[0]), verso: texto8((p[2] || [])[0]) };
      });
    } else {
      const js = JSON.parse(todas("SELECT models FROM col")[0][0] || "{}");
      Object.values(js).forEach((m) => modelos.set(String(m.id), { id: "a" + m.id, nome: m.name, tipo: m.type === 1 ? 1 : 0, css: m.css || "",
        campos: (m.flds || []).sort((a, b) => a.ord - b.ord).map((f) => f.name),
        modelos: (m.tmpls || []).sort((a, b) => a.ord - b.ord).map((t) => ({ nome: t.name, frente: t.qfmt, verso: t.afmt })) }));
    }
    const baralhos = new Map(L.baralhosDaColecao({ db }).map((d) => [String(d.id), d.nome]));
    progresso("Lendo o histórico de revisões…");
    const revlog = new Map();
    todas("SELECT id, cid, ease, type FROM revlog ORDER BY id").forEach(([id, cid, ease, tipo]) => {
      if (!(ease >= 1 && ease <= 4) || tipo === 4 || tipo === 5) return;   // 4 e 5 = reagendamento manual
      const l = revlog.get(String(cid)) || []; l.push([Number(id), Number(ease)]); revlog.set(String(cid), l);
    });
    progresso("Lendo notas e cartões…");
    const notas = new Map();
    todas("SELECT id, mid, flds, tags FROM notes").forEach(([id, mid, flds, tags]) => {
      const m = modelos.get(String(mid));
      notas.set(String(id), { id: "a" + id, modelo: m ? m.id : "m_basico", campos: String(flds).split("\x1f"),
        tags: String(tags || "").trim().split(/\s+/).filter(Boolean), baralho: "", criadaEm: Number(id), atualizadaEm: 0, origem: "anki", base: {} });
    });
    const agora = Date.now(), semFsrs = { n: 0 };
    const ag = agendador(0.9, 36500, false);
    let posicao = 0;
    todas("SELECT id, nid, did, odid, ord, type, queue, due, odue, ivl, reps, lapses, data FROM cards ORDER BY nid, ord").forEach(
      ([id, nid, did, odid, ord, tipo, fila, due, odue, ivl, reps, lapses, data]) => {
        const n = notas.get(String(nid)); if (!n) return;
        if (!n.baralho) n.baralho = baralhos.get(String(Number(odid) ? odid : did)) || "Sem baralho";
        let dados = {}; try { dados = JSON.parse(data || "{}"); } catch {}
        const venc = Number(odid) && Number(odue) ? Number(odue) : Number(due);
        const hist = revlog.get(String(id)) || [];
        const ultima = hist.length ? hist[hist.length - 1][0] : null;
        let card;
        if (Number(tipo) === 0) { card = paraGravar(cartaoVazio(n.criadaEm)); n.posicao = n.posicao ?? (Number(due) || posicao++); }
        else {
          let s = Number(dados.s), d = Number(dados.d);
          if (!(s > 0 && d > 0)) {
            // sem o FSRS ligado no Anki: o estado de memória vem do histórico de revisões, como faz o FSRS Helper
            semFsrs.n++;
            let c = cartaoVazio(hist.length ? hist[0][0] : n.criadaEm);
            hist.forEach(([ts, e]) => { c = ag.next(c, new Date(ts), e).card; });
            s = hist.length ? c.stability : Math.max(0.5, Number(ivl) || 1); d = hist.length ? c.difficulty : 5;
          }
          // revisão e aprendizado entre dias (fila 3): "due" em dias desde a criação da coleção (crt já está na hora
          // da virada do dia); aprendizado do mesmo dia: segundos desde 1970
          const emDias = Number(tipo) === 2 || Number(fila) === 3;
          const dueMs = emDias ? crt + venc * 86400e3 : venc * 1000;
          card = { due: dueMs, stability: s, difficulty: d, elapsed_days: 0, scheduled_days: Math.max(0, Number(ivl) || 0),
            learning_steps: 0, reps: Number(reps) || hist.length, lapses: Number(lapses) || 0,
            state: Number(tipo) === 2 ? FSRSLIB.State.Review : Number(tipo) === 3 ? FSRSLIB.State.Relearning : FSRSLIB.State.Learning,
            last_review: ultima || (Number(tipo) === 2 ? dueMs - Math.max(1, Number(ivl) || 1) * 86400e3 : agora) };
        }
        if (Number(fila) === -1) card.suspenso = true;
        n.base[Number(ord)] = card;
      });
    // imagens citadas nas notas
    progresso("Lendo as imagens…");
    const citadas = new Set(); notas.forEach((n) => n.campos.forEach((c) => imagensDoHtml(c).forEach((x) => citadas.add(x))));
    // imagens fixas dos modelos (ex.: "_logo.png") e do CSS (url(...))
    modelos.forEach((m) => {
      m.modelos.forEach((t) => [t.frente, t.verso].forEach((h) => imagensDoHtml(h).forEach((x) => citadas.add(x))));
      String(m.css || "").replace(/url\(\s*["']?([^"')]+)["']?\s*\)/gi, (_, x) => { if (!/^(data|https?):/i.test(x)) citadas.add(decod(x)); return ""; });
    });
    const midias = [];
    if (itens && itens.media) {
      let bruto = await L.extrairZip(bytes, itens.media, (b) => AnkiLocal.inflar(b)), nomes = {};
      if (bruto[0] === 0x7b) nomes = JSON.parse(new TextDecoder().decode(bruto));
      else {
        if (bruto[0] === 0x28 && bruto[1] === 0xb5) bruto = L.descomprimirZstd(bruto);
        (lerProto(bruto)[1] || []).forEach((ent, i) => { const p = lerProto(ent); nomes[String(p[255] ? p[255][0] : i)] = texto8((p[1] || [])[0]); });
      }
      Object.entries(nomes).forEach(([arq, nome]) => { if (citadas.has(nome) && itens[arq]) midias.push({ arq, nome }); });
    }
    const lista = [...notas.values()].filter((n) => Object.keys(n.base).length);
    lista.forEach((n) => { n.atualizadaEm = agora; });
    return { modelos: [...modelos.values()].filter((m) => m.modelos.length), notas: lista, midias, semFsrs: semFsrs.n,
      lerMidia: async (m) => { let b = await L.extrairZip(bytes, itens[m.arq], (x) => AnkiLocal.inflar(x)); if (b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd) b = L.descomprimirZstd(b); return b; },
      faltando: [...citadas].filter((x) => !midias.some((m) => m.nome === x)).length };
  } finally { db.close(); }
}
// grava o que foi lido; imagens comprimidas uma a uma (para não esgotar a memória do aparelho)
async function gravarImportacao(r, progresso = (_msg) => {}) {
  await Cartoes.salvarModelos(r.modelos);
  for (let i = 0; i < r.notas.length; i += 500) {
    progresso(`Gravando notas ${Math.min(i + 500, r.notas.length)} de ${r.notas.length}…`);
    await Cartoes.salvarNotas(r.notas.slice(i, i + 500).map((n) => ({ ...n, atualizadaEm: Date.now() })), true, false);
  }
  Cartoes._emit();
  let antes = 0, depois = 0;
  for (let i = 0; i < r.midias.length; i++) {
    if (i % 10 === 0) progresso(`Comprimindo imagens ${i + 1} de ${r.midias.length}…`);
    const m = r.midias[i];
    try {
      const b = await r.lerMidia(m), blob = new Blob([b], { type: tipoPeloNome(m.nome) }), c = await comprimirImagem(blob);
      antes += blob.size; depois += c.size;
      await Cartoes.guardarMidia(m.nome, c);
    } catch { /* imagem ilegível: o cartão mostra o nome no lugar */ }
  }
  return { antes, depois };
}

/* ---------- importação de texto + imagens (cartões montados fora, ex.: pelo Claude) ---------- */
// linhas "frente<TAB>verso[<TAB>tags]" (ou ; ou ,), ou JSON [{ frente, verso, baralho, tags }]
function lerCartoesTexto(texto) {
  const t = String(texto || "").replace(/^\uFEFF/, "").trim();
  if (!t) return [];
  if (t[0] === "[" || t[0] === "{") {
    let j; try { j = JSON.parse(t); } catch { return []; }
    return (Array.isArray(j) ? j : j.cartoes || []).map((c) => ({ frente: String(c.frente ?? c.front ?? ""), verso: String(c.verso ?? c.back ?? ""),
      baralho: c.baralho || c.deck || "", tags: Array.isArray(c.tags) ? c.tags : String(c.tags || "").split(/\s+/).filter(Boolean) }))
      .filter((c) => c.frente);
  }
  const linhas = t.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  const sep = /\t/.test(linhas[0]) ? "\t" : ";";
  const tab = sep === "\t" ? linhas.map((l) => l.split("\t")) : lerTabela(linhas.join("\n"), ";");
  return tab.map((c) => ({ frente: c[0] || "", verso: c[1] || "", baralho: "", tags: String(c[2] || "").split(/\s+/).filter(Boolean) }))
    .filter((c) => c.frente.trim());
}
