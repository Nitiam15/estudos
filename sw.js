/* Service worker — deixa o app abrir sem internet e controla as atualizações.
   Para publicar uma nova versão: altere VERSAO aqui e em version.json (e APP_VERSION no app). */
const VERSAO = "3.0.1";
const CACHE = "estudos-" + VERSAO;
const FB = "https://www.gstatic.com/firebasejs/13.3.0/";
// sem estes o app não abre: a versão nova só é instalada se todos vierem
const ESSENCIAIS = ["./", "./index.html", "./app.min.js", "./vendor/react.js", "./firebase-config.js", "./manifest.webmanifest"];
// ícones: melhor esforço (se um faltar no servidor, a atualização não trava; ele é buscado no primeiro uso com internet)
const EXTRAS = ["./icons/icone-192-v2.png", "./icons/icone-512-v2.png", "./icons/icone-maskable-512-v2.png", "./icons/icone-180-v2.png"];
// leitor da coleção do Anki (sql.js, 650 KB): só é baixado no primeiro uso e fica num cache próprio, que sobrevive às
// atualizações do app (3.0.1). Trocar LEITOR quando algum destes arquivos mudar.
const LEITOR = "leitor-anki-1";
const ARQ_LEITOR = /\/vendor\/(sql-wasm\.js|sql-wasm\.wasm|anki-leitor\.js)$/;
const FIREBASE = ["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"].map((f) => FB + f);

self.addEventListener("install", (ev) => {
  ev.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // "no-cache": confere com o servidor (ETag); arquivo que não mudou (React, sql.js) não é baixado de novo a cada versão
    const pedido = (u) => new Request(u, { cache: "no-cache" });
    await c.addAll(ESSENCIAIS.map(pedido));
    await Promise.all(EXTRAS.map((u) => c.add(pedido(u)).catch(() => {})));
    // Firebase: melhor esforço (se falhar, é baixado no primeiro uso online)
    await Promise.all(FIREBASE.map((u) => c.add(new Request(u, { mode: "cors" })).catch(() => {})));
  })());
  // não ativa sozinho: o app mostra o aviso "Nova versão disponível"
});

self.addEventListener("message", (ev) => { if (ev.data === "PULAR_ESPERA") self.skipWaiting(); });

self.addEventListener("activate", (ev) => {
  ev.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => (n.startsWith("estudos-") && n !== CACHE) || (n.startsWith("leitor-anki-") && n !== LEITOR))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  const url = new URL(req.url);

  // arquivo compartilhado com o app (AnkiDroid › Exportar › compartilhar): guarda e abre o app para ler
  if (req.method === "POST" && url.origin === location.origin && url.searchParams.has("compartilhar")) {
    ev.respondWith((async () => {
      try {
        const f = (await req.formData()).get("arquivo");
        if (f && typeof f !== "string") {
          await (await caches.open("anki-compartilhado")).put("./arquivo", new Response(f,
            { headers: { "x-nome": encodeURIComponent(f.name || ""), "x-data": String(f.lastModified || Date.now()) } }));
        }
      } catch (e) { /* abre o app mesmo assim */ }
      return Response.redirect("./?anki-compartilhado=1", 303);
    })());
    return;
  }
  if (req.method !== "GET") return;

  // version.json sempre da rede (é como o app descobre versões novas)
  if (url.origin === location.origin && url.pathname.endsWith("/version.json")) return;
  // lotes de cartões enviados pelo Claude: sempre da rede (cada lote novo precisa aparecer na hora)
  if (url.origin === location.origin && url.pathname.includes("/lotes/")) return;
  // roteiros dos rodízios: sempre da rede (o app guarda a última cópia válida para usar sem internet)
  if (url.origin === location.origin && url.pathname.includes("/roteiros/")) return;

  // configuração do Firebase: rede primeiro, cache se offline
  if (url.origin === location.origin && url.pathname.endsWith("/firebase-config.js")) {
    ev.respondWith(fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req)));
    return;
  }

  // leitor do Anki: cache próprio, guardado no primeiro uso
  if (url.origin === location.origin && ARQ_LEITOR.test(url.pathname)) {
    ev.respondWith((async () => {
      const c = await caches.open(LEITOR), achado = await c.match(req, { ignoreSearch: true });
      if (achado) return achado;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    })());
    return;
  }

  // arquivos do app e bibliotecas do Firebase: cache primeiro
  if (url.origin === location.origin || req.url.startsWith(FB)) {
    ev.respondWith((async () => {
      const achado = await caches.match(req, { ignoreSearch: url.origin === location.origin });
      if (achado) return achado;
      try {
        const r = await fetch(req);
        if (r.ok) { const cp = r.clone(); (await caches.open(CACHE)).put(req, cp); }
        return r;
      } catch (e) {
        if (req.mode === "navigate") return caches.match("./index.html");
        throw e;
      }
    })());
  }
  // demais endereços (login, Firestore) passam direto
});
