# Planejamento de Estudos: instalação

O app funciona sem internet e sincroniza o progresso entre Windows e Android pelo Firebase.
São três etapas, feitas uma única vez: **Firebase** (cerca de 15 min), **publicação no GitHub** (cerca de 10 min)
e **instalação nos aparelhos**.

---

## 1. Firebase

1. Acesse **console.firebase.google.com** com sua conta Google e clique em **Criar projeto**.
   Dê um nome (ex.: `estudos-residencia`). O Google Analytics pode ficar desativado.
2. No menu lateral, **Criação → Authentication → Vamos começar**. Em **Método de login**, ative:
   - **Google** (escolha seu e-mail como e-mail de suporte);
   - **E-mail/senha**.
3. **Criação → Firestore Database → Criar banco de dados.**
   Local: `southamerica-east1 (São Paulo)`. Modo: **produção**.
4. Na aba **Regras** do Firestore, apague o conteúdo, cole o do arquivo `firestore.rules` e clique em **Publicar**.
   Isso garante que cada conta só enxergue os próprios dados.
5. Clique na engrenagem → **Configurações do projeto** → em **Seus apps**, clique no ícone **Web `</>`**.
   Registre o app com qualquer apelido (não marque Firebase Hosting).
   Copie o bloco `firebaseConfig = { ... }` que aparece.
6. Abra o arquivo `firebase-config.js` num editor de texto e troque `window.FIREBASE_CONFIG = null;` por:
   ```js
   window.FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };
   ```
   (com os valores copiados). Salve.

> A `apiKey` do Firebase não é uma senha: ela identifica o projeto e pode ficar pública. Quem protege os dados
> são as regras do passo 4.

## 2. Publicação no GitHub Pages (grátis)

1. Crie uma conta em **github.com** e confirme o e-mail.
2. Descompacte o pacote do app numa pasta.
3. No canto superior direito, menu **+** → **New repository**. Nome: `estudos`.
   Visibilidade: **Public** — no plano gratuito o Pages só funciona em repositório público.
   Marque **Add a README file** e clique em **Create repository**.
4. **Add file → Upload files.** Abra a pasta descompactada, selecione **todos os itens de dentro dela**
   (inclusive as pastas `icons`, `vendor` e `fonte`) e arraste para a área de upload.
   Escreva uma mensagem (ex.: "app v1.2.0") e clique em **Commit changes**.
5. **Settings** → barra lateral, em "Code and automation", **Pages** → em "Build and deployment":
   Source **Deploy from a branch**, Branch **main**, pasta **/ (root)** → **Save**.
6. Aguarde alguns minutos e abra `https://SEU-USUARIO.github.io/estudos/`.
   A publicação pode levar até 10 minutos; a aba **Actions** mostra o andamento em
   *pages build and deployment*.
7. Volte ao Firebase: **Authentication → Configurações → Domínios autorizados → Adicionar domínio**
   e informe apenas `SEU-USUARIO.github.io` (sem `https://` e sem `/estudos`).
   Sem isso, o login com Google é recusado.

**Suba o conteúdo da pasta, não a pasta.** Se você arrastar a pasta inteira, os arquivos ficam numa subpasta
e o endereço muda, quebrando o app. Confira depois do envio: a lista de arquivos do repositório deve mostrar
`index.html` logo na primeira tela.

**Se aparecer aviso de segredo no envio.** O GitHub verifica segredos em repositórios públicos e reconhece
chaves de API do Google, como a que está no `firebase-config.js`. No Firebase para web essa chave é pública por
definição: ela identifica o projeto, e quem protege os dados são as regras do Firestore. Quando o aviso
aparecer, use a opção de permitir o envio (*Allow secret*, com o motivo *It's used in tests* ou *False positive*).

**Limites do envio pela web:** até 25 MiB por arquivo e 100 arquivos por vez. O pacote tem 18 arquivos,
o maior com cerca de 650 KB.

> Com o repositório público, qualquer pessoa com o endereço vê o código e a lista de temas do cronograma,
> mas **não** o seu progresso, que fica protegido no Firebase.

## 3. Instalação nos aparelhos

**Android (Chrome):** abra o endereço → menu **⋮** → **Instalar app** (ou *Adicionar à tela inicial*).
**Windows (Chrome ou Edge):** abra o endereço → ícone de instalar na barra de endereço
(ou menu → *Instalar Planejamento de Estudos*).

Em cada aparelho, **com internet**:
1. Abra o app instalado e vá em **Dados → Sincronização**.
2. Entre com **a mesma conta** nos dois (Google, ou e-mail e senha).
3. No segundo aparelho, o app avisa que a conta já tem progresso: toque em **OK** para usá-lo.

A partir daí o app abre e salva sem internet. As marcações feitas offline são enviadas quando a conexão volta,
e o cabeçalho mostra o estado: *sincronizado*, *enviando alterações* ou *offline · salvo no aparelho*.

### Trazer o progresso da versão anterior (opcional)
Na versão antiga: **Dados → Backup completo → Copiar**.
Na nova, **antes de fazer login**: **Dados → Exportar e restaurar** → cole no campo → **Restaurar backup**.
Depois faça o login: o progresso restaurado é enviado para a nuvem.

---

## Anki (opcional)

O app lê do Anki quantos cartões de cada tema estão vencidos e quantos você revisou na semana. Quando o baralho de
um tema zera e houve revisão desde sábado, a revisão de flashcards daquele tema é marcada sozinha. Basta ativar a
leitura em **um** aparelho: as contagens chegam aos outros pela sincronização.

Em **Dados → Anki** → marque **Ler do Anki neste aparelho** e escolha de onde ler:

### AnkiDroid neste aparelho (pasta) — sem computador
Requer Chrome 132 ou mais novo no Android (veja em *Configurações → Sobre o Chrome*).
1. Toque em **Conectar pasta do AnkiDroid** e escolha **Armazenamento interno › AnkiDroid**
   (o AnkiDroid do F-Droid guarda a coleção ali). O app só lê; nunca altera a sua coleção.
2. A primeira leitura já associa os baralhos às aulas; confira em **Ver associações**.
3. Depois, o app lê ao abrir, ao voltar do AnkiDroid e ao tocar em **Ler do Anki** no topo da semana.
   O Chrome pode pedir para confirmar o acesso à pasta de novo depois que o app é fechado: é só permitir.

Revisões feitas com o AnkiDroid ainda aberto entram na leitura. Se a coleção não estiver na pasta, o app usa o
backup mais recente do AnkiDroid (pasta *backup*), que pode estar algumas horas atrasado.
Se o seletor não deixar escolher a pasta, ou aparecer "Reconecte a pasta do AnkiDroid", toque em
**Pasta conectada · trocar** e escolha a pasta de novo.

### Arquivo exportado do Anki — funciona em qualquer aparelho
1. No AnkiDroid: **⋮ → Exportar coleção** (sem mídia) → compartilhe com **Estudos**. O app abre e lê o arquivo.
   Também dá para salvar o arquivo e tocar em **Importar do Anki** (topo da semana) ou **Escolher arquivo
   exportado** (Dados → Anki). No Anki do computador: *Arquivo → Exportar → Coleção do Anki (.colpkg)*.
2. Servem `.colpkg` e `.anki2`, inclusive os backups automáticos do AnkiDroid. Um `.apkg` (pacote de um
   baralho) atualiza só as aulas dos baralhos que ele contém; exportado sem agendamento, ele é recusado
   (não tem o histórico de revisões).
3. Um arquivo mais antigo que a última leitura é ignorado, para não desfazer dados mais novos.

*Estudos* só aparece na lista de compartilhamento com o app instalado (Instalar app), não numa aba do navegador.

### Anki no computador (AnkiConnect)
1. No Anki do computador: **Ferramentas → Complementos → Obter complementos** → código **`2055492159`**
   (AnkiConnect) → reinicie o Anki.
2. **Ferramentas → Complementos → AnkiConnect → Configuração.** Na linha `"webCorsOriginList"`, acrescente o
   endereço do app, assim:
   ```json
   "webCorsOriginList": ["http://localhost", "https://SEU-USUARIO.github.io"],
   ```
   Salve e reinicie o Anki.
3. No app, **no computador**: escolha *Anki no computador* → **Testar conexão** → **Associar baralhos**.
4. Se o Chrome ou o Edge perguntarem se a página pode acessar outros apps e serviços deste dispositivo, permita.

Com o Anki aberto, o app lê as contagens ao abrir, a cada 5 minutos e ao tocar em **Ler do Anki agora**.
Revisões feitas no AnkiDroid entram nessa conta só depois que o AnkiDroid e o Anki do computador sincronizarem
com o AnkiWeb.

### Um aparelho lê por vez
Se a leitura estiver ligada em mais de um aparelho (por exemplo, AnkiConnect no computador e a pasta no tablet),
só o último que leu **à mão** (botão *Ler do Anki*, arquivo importado ou compartilhado) continua lendo sozinho.
Os outros mostram "Contagens lidas no …" e não leem automaticamente; tocar em *Ler do Anki* num deles passa a
vez para ele. Isso evita que duas coleções ainda não sincronizadas marquem e desmarquem as revisões.
Desligar *Ler do Anki neste aparelho* libera a vez.

### Associações e marcação
- **Associar baralhos** compara os nomes dos seus baralhos com as aulas do cronograma. Em **Ver associações**,
  aulas em amarelo estão sem baralho, e dá para remover (✕) ou adicionar baralhos.
- Revisão marcada pelo Anki aparece como *pelo Anki* nos concluídos. Se uma leitura posterior mostrar cartões
  vencidos de novo naquele baralho, ela volta para as pendências; quando zerar, é marcada outra vez.
- Você sempre pode marcar (✓) ou desmarcar (✕) à mão. Marcou à mão: o app não desmarca sozinho.
  Desmarcou à mão: o app só volta a marcar depois que você revisar novos cartões daquele baralho.
- Na aba **Mapa**, os botões **+** e **−** de cada matéria avançam ou recuam uma etapa da escada.

## Semana do extensivo

O app avança sozinho a semana do Medcurso a cada sábado, junto com a virada da semana de estudo.
Em **Dados → Semana atual e prova** dá para corrigir à mão, por exemplo se o extensivo pausar ou se você quiser
pular semanas; a partir daí a contagem automática segue do valor que você deixou.

## Fechamento da semana

Na primeira abertura depois da virada (sábado), o app mostra o que estava planejado para a semana que fechou
e ficou sem marcar. Marque o que você fez e esqueceu de registrar (há "marcar todas" em cada grupo) e toque em
**Registrar**: esses itens contam para a semana anterior, saem das metas redistribuídas e avançam na escada com a
data do fim daquela semana. **Nada a acrescentar** encerra sem mudar nada; **Agora não** adia o painel para a
próxima abertura. A resposta vale para todos os aparelhos sincronizados.

### Assuntos para manter na semana

Logo depois (ou direto, se não ficou nada sem marcar), o painel pergunta **se você quer manter algum assunto
nesta semana**. Ele mostra o que sobrou da semana passada e foi empurrado para depois e, em **Adiantar das próximas
semanas**, o que está previsto para as duas semanas seguintes. Os escolhidos entram nesta semana logo depois das
aulas dela, e o que não couber do restante vai para as próximas semanas. **Seguir o plano** deixa o app decidir.
Durante a semana, o atalho abaixo do título do checklist reabre a escolha para acrescentar ou tirar assuntos;
os mantidos aparecem com a marca "mantido nesta semana". Não dá para manter uma aula de semana futura (ela tem a
semana dela), questões antes da aula correspondente, nem uma bônus que você trocou.

## Prioridade das aulas da semana

As aulas programadas para a semana do extensivo entram sempre na sua própria semana e reservam os pontos delas
antes de tudo. Depois entram as revisões e as questões já vencidas, e só então as questões das aulas novas, que
nunca aparecem antes da semana da própria aula — mesmo que você assista a aula antes. Questões, revisões, bônus e pendências ocupam apenas o que sobra da capacidade e escorrem para as
semanas seguintes quando não cabem. O que você já cumpriu na semana continua contando na capacidade dela: terminar
cedo não puxa mais metas para a mesma semana.

As revisões seguem os marcos do Medcurso contados a partir da aula (1 semana, 1 mês, 2, 4 e 6 meses depois dela).
Se uma etapa foi feita com atraso, a seguinte espera ao menos uma semana depois dela. Se as duas aulas da semana sozinhas passarem da capacidade configurada, o app
avisa no topo do checklist e sugere aumentar a capacidade em **Dados → Capacidade semanal**.

## Troca das aulas bônus

No primeiro acesso de cada semana, se houver aulas bônus na agenda, o app pergunta se você quer trocá-las.

- **Manter estas** segue com as sugeridas.
- **Escolher** abre a lista: marque as que quer trocar (vêm todas marcadas) e confirme.
- As trocadas saem da semana e voltam ao fim da fila depois de algumas semanas (padrão: 4, ajustável em
  **Dados → Aulas bônus**). No lugar delas entram outras do mesmo nível de estrelas, enquanto houver.
- Depois de responder, o atalho **trocar**, no cabeçalho do grupo "Aulas bônus", reabre a escolha quando quiser.

## Atualizações

1. Eu gero um pacote com os arquivos alterados. A partir da próxima atualização, ele **não traz o
   `firebase-config.js`**, para não apagar a sua configuração.
2. No GitHub: **Add file → Upload files** → arraste os arquivos (os de mesmo nome são substituídos) → **Commit changes**.
   A nova versão fica no ar em 1 a 10 minutos.
3. Nos aparelhos, com internet, o app verifica sozinho ao abrir e a cada hora. Quando encontra a versão nova,
   baixa em segundo plano e mostra **"Nova versão disponível · Atualizar"**. Tocando em *Atualizar*, recarrega em
   cerca de um segundo. Se você ignorar o aviso, a versão nova entra na próxima vez que o app for fechado e aberto.
4. Atualize **todos os aparelhos** logo depois de publicar: versões diferentes abertas ao mesmo tempo podem
   discordar sobre o checklist da semana (o app detecta e para de disputar, mas o ideal é deixar todos iguais).
5. Sem internet não há verificação: a versão instalada continua funcionando normalmente.

O progresso não é afetado: ele fica guardado no aparelho e no Firebase, separado do código.

**Ícone do app instalado.** O Chrome só troca o ícone de um app já instalado quando o arquivo do ícone muda de
nome (a partir da 1.8 os ícones são `icone-*-v2.png`) e, mesmo assim, no tempo dele:
- *Computador (Chrome 144+)*: menu **⋮** do app → **Revisar atualização do app** (aparece quando há ícone novo)
  → **Atualizar**. Se não aparecer, desinstale e instale de novo pelo navegador; o progresso volta pelo login.
- *Android*: o Chrome confere o app instalado ao abri-lo (no máximo uma vez por dia) e só aplica a troca com
  o app fechado, o aparelho **carregando** e no **Wi-Fi**; pode levar alguns dias. Para adiantar: digite
  `about://webapks` na barra do Chrome, toque em **Update** no *Planejamento de Estudos*, feche o app e deixe o
  aparelho carregando no Wi-Fi por alguns minutos (o estado passa de *Pending* para *Successful*).

## Limitações conhecidas

- A **primeira abertura** em cada aparelho e o **primeiro login** precisam de internet.
- Se o login com Google abrir e fechar sem concluir no app instalado, use e-mail e senha: funciona igual.
- Marcações diferentes feitas em dois aparelhos offline são **combinadas**. Se o **mesmo item** for alterado
  nos dois antes de sincronizar, vale a última alteração enviada.
- Apagar os dados do navegador ou desinstalar o app remove a cópia local. Com login feito, basta entrar de novo
  para recuperar tudo da nuvem.

## Estrutura

| Arquivo | Função |
|---|---|
| `index.html`, `app.js` | o aplicativo |
| `vendor/react.js` | biblioteca React, incluída para funcionar offline |
| `vendor/anki-leitor.js`, `vendor/sql-wasm.*` | leitura da coleção do Anki no próprio aparelho (sql.js 1.12) |
| `sw.js` | funcionamento offline e controle de versões |
| `version.json` | versão publicada (usada para detectar atualizações) |
| `firebase-config.js` | configuração do seu projeto Firebase |
| `firestore.rules` | regras de segurança (colar no console, não precisa estar no GitHub) |
| `manifest.webmanifest`, `icons/` | nome e ícones do app instalado |
| `fonte/` | código-fonte (`app.jsx`) e script de compilação |
