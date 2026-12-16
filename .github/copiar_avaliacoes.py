#!/usr/bin/env python3
"""Copia o relatório de avaliações dos flashcards do Firestore para o ramo "avaliacoes" deste repositório.

O app grava avaliacoes_claude/{uid} no Firestore, com o relatório cifrado com a chave dos lotes (o documento é de
leitura pública e não abre sem a chave). Este script, rodado pela automação .github/workflows/avaliacoes.yml, lista
esses documentos e grava cada um como <uid>.bin no ramo "avaliacoes", que a conversa de flashcards lê com
ler_avaliacoes.py. Só faz commit quando algo muda, ou quando veio de um pedido (PEDIDO = sha do push que o pediu).

Variáveis: REMOTO (URL do repositório com credencial), PEDIDO (opcional), FIREBASE_CONFIG (URL ou caminho do
firebase-config.js; padrão: o do próprio repositório), FIRESTORE (base da API, para testes).
"""
import base64, json, os, re, subprocess, sys, tempfile, urllib.error, urllib.parse, urllib.request

RAMO = "avaliacoes"


def ler_config():
    fonte = os.environ.get("FIREBASE_CONFIG", "firebase-config.js")
    texto = (urllib.request.urlopen(fonte, timeout=30).read().decode() if re.match(r"https?://", fonte)
             else open(fonte, encoding="utf-8").read())
    proj = re.search(r"projectId\s*:\s*[\"']([^\"']+)", texto)
    chave = re.search(r"apiKey\s*:\s*[\"']([^\"']+)", texto)
    if not proj:
        sys.exit("projectId não encontrado no firebase-config.js")
    return proj.group(1), chave.group(1) if chave else None


def baixar(url, api_key):
    # sem a apiKey primeiro (a leitura é pública); se o projeto exigir, tenta com ela
    for u in (url, url + ("&" if "?" in url else "?") + "key=" + urllib.parse.quote(api_key) if api_key else None):
        if not u:
            continue
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"Referer": "https://github.com/"}), timeout=30))
        except urllib.error.HTTPError as e:
            erro = f"{e.code} {e.read()[:300]!r}"
    sys.exit(f"o Firestore recusou a leitura ({erro}); confira se as regras novas foram publicadas")


def documentos():
    proj, api_key = ler_config()
    base = os.environ.get("FIRESTORE", "https://firestore.googleapis.com/v1")
    url = f"{base}/projects/{proj}/databases/(default)/documents/avaliacoes_claude?pageSize=100"
    docs, token = [], None
    while True:
        d = baixar(url + (f"&pageToken={urllib.parse.quote(token)}" if token else ""), api_key)
        docs += d.get("documents", [])
        token = d.get("nextPageToken")
        if not token:
            return docs


def git(*a, cwd):
    return subprocess.run(["git", *a], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def main():
    remoto, pedido = os.environ["REMOTO"], os.environ.get("PEDIDO", "")
    docs = documentos()
    pasta = tempfile.mkdtemp()
    git("init", "-q", cwd=pasta)
    git("remote", "add", "origin", remoto, cwd=pasta)
    if subprocess.run(["git", "fetch", "-q", "--depth", "1", "origin", RAMO], cwd=pasta, capture_output=True).returncode == 0:
        git("checkout", "-q", "-b", RAMO, "FETCH_HEAD", cwd=pasta)
    else:
        git("checkout", "-q", "--orphan", RAMO, cwd=pasta)
    estado, gravados = {}, set()
    for doc in docs:
        uid = doc["name"].rsplit("/", 1)[1]
        b64 = doc.get("fields", {}).get("dados", {}).get("bytesValue", "")
        dados = base64.b64decode(b64) if b64 else b""
        if not re.fullmatch(r"[\w-]{1,128}", uid) or dados[:4] != b"ELT1":
            continue
        with open(os.path.join(pasta, uid + ".bin"), "wb") as f:
            f.write(dados)
        gravados.add(uid + ".bin")
        estado[uid] = doc.get("updateTime", "")
    for arq in os.listdir(pasta):
        if arq.endswith(".bin") and arq not in gravados:
            os.remove(os.path.join(pasta, arq))
    with open(os.path.join(pasta, "estado.json"), "w") as f:
        json.dump({"documentos": estado}, f, indent=1, sort_keys=True)
    with open(os.path.join(pasta, "LEIA-ME.md"), "w") as f:
        f.write("Relatório de avaliações dos flashcards, cifrado com a chave dos lotes e copiado do Firestore pela "
                "automação `.github/workflows/avaliacoes.yml`. Leia com `ler_avaliacoes.py`; não edite à mão.\n")
    if pedido:
        with open(os.path.join(pasta, "pedido.txt"), "w") as f:
            f.write(pedido + "\n")
    git("add", "-A", cwd=pasta)
    if subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=pasta).returncode == 0:
        print(f"nada mudou ({len(gravados)} documento(s))")
        return
    git("-c", "user.name=Avaliações dos flashcards", "-c", "user.email=avaliacoes@users.noreply.github.com",
        "commit", "-q", "-m", f"Avaliações: {len(gravados)} documento(s)" + (f" · pedido {pedido[:7]}" if pedido else ""), cwd=pasta)
    git("push", "-q", "origin", f"HEAD:refs/heads/{RAMO}", cwd=pasta)
    print(f"ramo {RAMO} atualizado ({len(gravados)} documento(s))")


if __name__ == "__main__":
    main()
