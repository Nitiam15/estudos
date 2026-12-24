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
   Desde 23/12/2026 as regras liberam só a conta do dono (o id está no arquivo): contas que outras pessoas criarem
   pelo app não leem nem gravam nada. Quem copiar o app troca o id pelo da própria conta (Authentication › Users,
   coluna "User UID"), depois de entrar uma vez no app.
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

**Botão voltar (Android, 2.8.1).** O voltar do celular não fecha mais o app: fecha o que estiver aberto por cima
(imagem ampliada, avaliação de cartão, editor, sessão de estudo) e, sem nada aberto, leva para a aba **Semana**; na
Semana, fica nela. No editor com texto digitado, pergunta antes de descartar, como o ✕. O Chrome só deixa o app
segurar o voltar depois de algum toque na tela: logo ao abrir, antes de tocar em qualquer coisa, o voltar ainda pode
fechar o app. Depois de um toque, aguenta 20 voltar seguidos sem tocar de novo.

A partir daí o app abre e salva sem internet. As marcações feitas offline são enviadas quando a conexão volta,
e o cabeçalho mostra o estado: *sincronizado*, *enviando alterações* ou *offline · salvo no aparelho*.

Como funciona (desde a 2.2): cada alteração vira um **evento** com o horário em que foi feita, e cada aparelho
grava só os próprios documentos (`plano_eventos`, um por aparelho e dia). Nenhum aparelho sobrescreve o outro: em
cada campo vale a alteração mais recente, e desfazer é só mais um evento. Na primeira abertura da 2.2, o progresso
já salvo na nuvem pelas versões anteriores entra como ponto de partida, sem precisar fazer nada. A virada de
semana (fechar a anterior e montar a nova) espera a nuvem ser lida, para não usar marcações desatualizadas.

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

## Semana do curso

O app avança sozinho a semana do curso a cada sábado, junto com a virada da semana de estudo.
Em **Dados → Semana atual e prova** dá para corrigir à mão, por exemplo se o curso pausar ou se você quiser
pular semanas; a partir daí a contagem automática segue do valor que você deixou.

## Curso de 2027: importar o cronograma

Sem nada importado, o app usa o cronograma do MEDCURSO 2026. Para outro curso (como o MED 2027):

1. **Atualize todos os aparelhos** para a 2.0 antes de importar. Uma versão antiga continua mostrando o curso
   anterior e disputa o checklist com as outras.
2. No Notion, abra a base do MEDPlanner do curso novo → **⋯ → Exportar**, formato **Markdown e CSV**; o CSV vem
   dentro do .zip baixado (ou peça para eu gerar o arquivo a partir do Notion).
3. No app: **Dados → Curso e cronograma**, informe o nome e o início do curso e escolha o arquivo (ou cole o texto).
4. Confira a prévia (aulas, semanas, bônus com estrelas) e toque em **Ativar este cronograma**.

O app baixa um backup do progresso anterior antes de trocar. Histórico semanal, escala, registro de questões e
ajustes continuam. A semana do app começa no sábado: um curso que começa num domingo tem a semana 1 a partir do
sábado anterior. Antes do início, nada do curso novo entra no plano; as aulas bônus só entram a partir da semana
em que são liberadas.

Colunas reconhecidas: semana, área, aula principal, aulas bônus (uma por linha; "-" é nenhuma) e
"Nº de questões" (25-20-15-10-5 = trilha A, 15-10-10-5-5 = B, 10-10-5-5-5 = C). As estrelas das bônus vêm das
estatísticas de 2021–2025 quando o título coincide com o de 2026; as demais entram sem estrelas.

## Internato, escala e plano do dia

Em **Dados → Internato**, escolha o grupo e o subgrupo e toque em **Preencher os blocos**: os rodízios do 6º ano
da EPM/Unifesp 2027 (04/01 a 31/10, com as férias de 31/05 a 06/06) entram na ordem e com as datas da matriz. Também
dá para montar à mão: início do primeiro bloco e os blocos na ordem, com a duração em semanas e o perfil de carga
(ambulatório, enfermaria, UTI ou pronto-socorro, férias). Os perfis do calendário são uma estimativa inicial
(emergências e anestesiologia como UTI ou pronto-socorro; neurocirurgia, enfermarias, neonatal, obstetrícia e
geriatria como enfermaria), e os minutos de cada perfil também: ajuste com o uso. **1 ponto = 18 minutos** por padrão (aula 90 min, questões 36, revisão 18).

Quando a escala de um mês sair, abra **Plano → Escala do internato** e toque nos dias: cada toque alterna entre
plantão diurno (PD), plantão noturno ou de 24 h (PN, o dia seguinte vira pós-plantão), folga (F), sem estudo (×)
e nada. Marcar um dia já dá a escala do mês como lançada. Antes disso, o app desconta os plantões esperados do
bloco e planeja com 80% (números em amarelo).

A **meta da semana** continua em pontos e é fixada no sábado. Ela só muda no meio da semana se a escala mudar;
nesse caso o app mostra a meta inicial e a ajustada. O cartão **Hoje** mostra o que cabe nos minutos do dia, e
cada item do restante da meta traz o dia sugerido.

**Meta da semana e plano do dia compatíveis (2.8).** As duas usam os mesmos minutos de cada dia: a capacidade da
semana nunca passa da soma dos dias, e o plano dos dias soma exatamente a meta (só as aulas da própria semana, que
entram mesmo acima da capacidade, podem passar). Fora do internato, os pontos da semana são espalhados
igualmente pelos 7 dias (27 pontos × 18 min = 69 min por dia). Item maior que o tempo de um dia (uma aula de 1 h 30
em dias de 1 h 09) é **dividido em partes** pelos dias seguintes ("parte 1 de 2"); o ✓ de uma parte guarda só os
minutos dela, e o item dá os pontos quando a última parte é concluída (ou com **concluir tudo**). Parte feita pode
ser desfeita. Para não picar um item em partes de poucos minutos, um dia pode passar até 9 min do tempo dele. Só o
que não cabe na soma dos dias que restam fica marcado como "além do tempo do dia", no último dia.

Com os **flashcards do app** ligados, o tempo previsto deles fora das revisões do plano (a média dos próximos 7 dias,
revista uma vez por semana, no sábado) sai de cada dia, na meta e no plano do dia. O cartão Hoje mostra o tempo do
dia, a parte dos flashcards e o que fica para o plano. Desde a 2.9.2 isso vale também fora do internato: os pontos por
semana são o tempo total de estudo, com os flashcards dentro dele, e a carga de cada dia (plano + flashcards) cabe no
tempo do dia. Em Dados › Capacidade semanal dá para recalcular esse tempo na hora.

**Usabilidade e segurança (2.9.3).** Botões e caixas de marcar com área de toque de 44 px; cabeçalho da Semana
compacto (o cartão Hoje aparece na primeira tela); botão + que some ao rolar para baixo; "Importar todos" no alto dos
Lotes do Claude, com a lista recolhida; fontes mínimas maiores e rótulos do gráfico de pontos legíveis no celular. O
`index.html` traz uma política de segurança de conteúdo (CSP): só scripts do próprio app e do Firebase/Google, imagens
só locais (os cartões), nada de objetos ou formulários externos. Um HTML de cartão que escapasse da limpeza não conseguiria
rodar script nem chamar outro site.

**Explicações atrás do "i" (3.0.1).** Na Semana, a meta mostra só os números (meta ajustada, tempo para o plano nos
dias que restam); a explicação de como a meta é calculada (dias que restam, flashcards descontados, escala estimada)
abre no "i" ao lado. No gráfico de pontos, a frase sobre as cores também foi para um "i"; as legendas continuam à
vista. A abertura da Semana ficou com cerca de 60 palavras fixas a menos. No **Mapa**, cada semana fica numa linha
(temas e porcentagem) e abre com um toque; a semana atual começa aberta, e as que estão a mais de 2 semanas à frente
ficam num botão (a aba caiu de cerca de 6 telas de altura para 3). No **Bônus**, a fila prioritária mostra as 8
primeiras (as outras num botão) e as explicações das estrelas vão para um "i" (de 3 telas para pouco mais de 1). O
**leitor do Anki** (sql.js, 650 KB) deixou de ser baixado a cada versão: vem no primeiro uso e fica guardado num
cache próprio, que sobrevive às atualizações (trocar `LEITOR` no `sw.js` quando esses arquivos mudarem).

**Meta da semana × dias (2.9.2).** Um item só entra numa semana se couber inteiro na capacidade dela (antes, o primeiro
item de uma semana vazia entrava mesmo maior que ela). A semana em andamento conta só o tempo dos dias que restam (de
hoje em diante, menos o já feito hoje) mais o que já foi feito: se dias passam sem estudo, sai da meta o que não cabe
mais nos dias seguintes, e isso vai para as próximas semanas (a aba Semana mostra a meta do início e a ajustada). Um item
começado (com partes feitas) só precisa do que falta dele e entra antes das demais pendências. A única exceção são as
aulas da própria semana do curso e os assuntos que você manteve, que ficam na semana mesmo acima do que cabe (com
aviso).

**Roteiro do rodízio (2.9.0).** Nos rodízios com planejamento cadastrado (por enquanto, Neurocirurgia), a aba **Semana** mostra
o cartão *Rodízio*: horários fixos do dia, aula sugerida e as entregas com prazo, desde 14 dias antes do início. As
marcações sincronizam entre os aparelhos. Os horários não alteram os minutos de estudo. Desde a 2.9.1, outro rodízio
entra pelo arquivo `roteiros/roteiros.json` (abaixo), sem mudar o código.

**Roteiros sem versão nova (2.9.1).** Os roteiros ficam em `roteiros/roteiros.json`, lido pelo app ao abrir (e ao voltar
a ele, no máximo a cada 10 min): um rodízio novo ou uma correção aparece sem atualizar o app. A última cópia válida
fica no aparelho para usar sem internet; um arquivo inválido é recusado e o app segue com o que tinha (Dados →
Internato mostra a origem e o erro, se houver); sem arquivo e sem cópia, vale a Neurocirurgia que veio com o app.
Todos os campos são opcionais menos `id` e `casa` (parte do nome do bloco, sem acentos): `semana` (horários por dia),
`semHorario`, `depois`, `fds`, `avisos`, `frequencia`, `avaliacao`, `aulas` (marcáveis), `entregas` (uma ou várias),
`secoes` (qualquer outra informação) e `confirmar`. Ids estáveis mantêm as marcações quando o arquivo é corrigido.
O campo `estudo` adapta o plano ao tempo livre do rodízio, também sem versão nova: `semana` (por dia da semana) e
`dias` (por dia do bloco, 0 = primeiro, vence a semana) aceitam `min` (minutos livres no dia, no lugar do perfil do
bloco) e/ou `extra` (acréscimo certo, como uma tarde livre, somado depois da margem de quando a escala ainda não
saiu), com `motivo`; `plantoesSemana` troca os plantões esperados do perfil. Plantão, folga ou "sem estudo" marcados
na escala sempre valem mais. A meta da semana, o plano do dia e o agendamento dos cartões se refazem quando chega
um arquivo com tempo novo, e o cartão Hoje diz quando o tempo do dia veio do roteiro.
Durante um rodízio, o cartão também anuncia o próximo, a até 14 dias. O repositório é público: nada de nomes nem
e-mails no arquivo.

## Flashcards no app

A aba **Cartões** guarda e agenda os flashcards no próprio app, sem depender do Anki depois da importação.

- **Importar do Anki**: no AnkiDroid, menu ⋮ → Exportar → “Coleção do Anki (.colpkg)” com mídia (ou um baralho
  .apkg). Entram notas, tipos de nota (com o CSS), baralhos, etiquetas, cartões suspensos, imagens e o estado de
  memória de cada cartão: o do FSRS do Anki, quando ligado, ou o calculado pelo histórico de revisões. As imagens
  ficam com o nome original e são comprimidas (WebP, até 1600 px). A oclusão de imagem do Anki é mostrada e
  revisada; as formas só podem ser editadas no Anki.
- **Revisar**: Errei, Difícil, Bom e Fácil (teclas 1 a 4; espaço mostra a resposta e depois vale Bom), com o
  intervalo de cada botão, desfazer, editar e suspender. O agendamento é o FSRS-6 (biblioteca ts-fsrs), com
  retenção desejada de 90% e limite de cartões novos por dia ajustáveis em **Ajustes**. Nenhum intervalo passa da
  data da prova. Como no Anki, a data de cada revisão varia alguns dias; aqui a variação favorece os dias com mais
  tempo pela escala do internato, e dias “sem estudo” não recebem revisões.
- **Criar cartões**: o botão **+** (canto de baixo, em todas as abas menos Mapa e Dados) abre o editor com o cursor na
  frente. O tipo se escolhe com um toque (Básico, Frente e verso, Omissão); no Básico, selecionar um trecho e tocar
  em [...] já transforma a nota em omissão. Foto, Galeria, imagem colada (Ctrl+V) ou arrastada entram comprimidas;
  texto colado entra sem a formatação de origem. O baralho é o último usado, e as aulas de hoje e da semana
  aparecem como atalhos. **Salvar** (ou Ctrl+Enter) guarda, limpa os campos e mantém tipo e baralho para o próximo;
  "desfazer" tira o último criado. O app avisa nota repetida no mesmo baralho e pede confirmação antes de descartar
  o que foi digitado. **Prévia** mostra a frente e o verso como vão aparecer na revisão.
- **Importar texto**: cartões montados fora (por exemplo, pelo Claude), uma nota por linha (frente, TAB, verso,
  etiquetas) ou JSON, com as imagens citadas por `<img src="nome-do-arquivo.jpg">` e escolhidas junto.
- **Lotes do Claude**: a conversa de flashcards publica cada lote aprovado na pasta `lotes/` deste site, cifrado
  (AES-256-GCM): o repositório é público, e só quem tem a chave lê. A chave entra uma vez, pelo link que o Claude
  manda (`…/estudos/#chave-lotes=…`) ou colada em Cartões › Ajustes, e vale para todos os aparelhos da conta. Os
  lotes novos aparecem no alto da aba Cartões, com **Importar**. Cada nota é identificada pelo GUID do lote:
  reimportar um lote corrigido atualiza o texto sem perder agendamento nem respostas, e a nota que saiu do lote é
  apagada. Um lote importado num aparelho não aparece de novo nos outros.
  Desde a 2.4, os cartões dos lotes têm o campo **Minhas anotações**, que um reenvio nunca troca. Frente e verso
  editados no app ficam como você deixou (o editor mostra a versão nova do Claude e oferece **Usar a versão nova**);
  cartão apagado por você não volta; e cartão que saiu do lote só é apagado se você não mexeu nele.
  **Desde a 3.0, só o que mudou é baixado.** Junto de `lotes/`, o repositório tem `lotes/v2/`, gerado a partir dela
  na publicação (`.github/lotes_v2.mjs`, chamado pelo `publicar_lotes.mjs`): o texto de cada lote sem as imagens e
  cada imagem num arquivo próprio, cifrado, com o nome tirado do conteúdo. Numa correção, o app baixa o texto e só as
  imagens que mudaram (a correção de 23/12, com 242 cartões e 21 imagens, cai de 30 MB para cerca de 2 MB; uma
  correção só de texto, para 0,4 MB), e só elas vão para o Firebase. `lotes/` continua como era (é o que a conversa
  de flashcards gera e compara, e o que versões antigas leem); lote que não estiver em `lotes/v2` na mesma versão
  vem inteiro de `lotes/`. Uma vez em cada aparelho, fora dos dados móveis e em segundo plano, o app troca as imagens
  dos lotes já importados pelas de `lotes/v2` (cerca de 30 MB, uma vez): assim fica sabendo quais tem e corrige a
  imagem que outro aparelho tenha atualizado. Depois disso, nada é baixado de novo sem correção.
- **Cards antigos (2.6)**: com lotes no app, o painel dos lotes lista os cards que vieram do Anki ou de texto importado,
  agrupados pelo baralho principal (os criados no app nunca entram). Os marcados saem do estudo ao tocar em
  **Importar todos … e retirar os antigos** (ou **Retirar**, se os lotes já foram importados). Antes, o app baixa um
  backup dos cartões; as respostas continuam guardadas e **Cartões › Ajustes › Cards antigos › Restaurar** desfaz.
  **Manter todos** encerra a pergunta (**Rever**, em Ajustes, reabre). Os baralhos dos lotes são associados sozinhos
  às aulas do plano, sem tirar associações que já existiam.
- **Cartões por dia (2.7.1)**: no fim da aba Cartões, um gráfico como o do Anki: barras por dia com novos (primeira
  resposta), reforços (outra resposta no mesmo dia) e revisões, em 1 mês, 3 meses ou 1 ano (este por semana), em
  quantidade ou tempo. Toque numa barra para ver o dia; abaixo, dias estudados, total e médias, e "ver em tabela".
- **Ordem dos cartões novos (2.7)**: primeiro os baralhos da aula assistida mais recente; depois os das outras aulas
  assistidas nos últimos 14 dias, da mais recente para a mais antiga; depois a ordem do curso, que vem do lote
  (`posicao` de cada nota). Vale dentro do limite diário de novos; ao estudar um baralho só, segue a ordem dele.
  Na sessão, os novos vêm antes das revisões programadas: primeiro os novos e os reforços deles (passos de 1, 6 e
  10 min, adiantados em até 20 min), depois as revisões. Cartão de revisão esquecido volta quando vence, entre as
  revisões, e o cartão que acabou de sair nunca é repetido na hora se houver outro.
  Os baralhos dos lotes do Claude são ligados às aulas pelo mapa da conversa de flashcards (identificados pelo GUID
  `mc-<baralho>-NNN`); um baralho que cobre duas aulas (Glomerulopatias I e II, por exemplo) liga às duas. Baralhos
  de fora dos lotes continuam com a associação automática.
- **Avaliar cartões**: na revisão, depois de mostrar a resposta, **👍 bem feito** e **👎 mal feito** ficam sempre à
  mão (são opcionais). No 👎 dá para marcar motivos, escrever um comentário e não mostrar mais o cartão (ele volta
  sozinho se o Claude mandar uma versão corrigida). Em Cartões › **Avaliações para o Claude** fica o relatório
  completo ("ver o relatório completo"); "ver todas" permite desfazer.
- **Envio automático ao Claude**: logado e com a chave dos lotes, o app grava o relatório completo em
  `avaliacoes_claude/{uid}` no Firestore, cifrado com a chave dos lotes (agrupa 15 s; sem internet, vai quando a
  conexão volta). A automação `.github/workflows/avaliacoes.yml` copia esse documento a cada hora para o ramo
  `avaliacoes` deste repositório (o site publica só o `main`), e na hora quando a conversa de flashcards faz um push
  no ramo `avaliacoes-pedido`; a conversa lê o ramo com `ler_avaliacoes.py` antes de criar ou revisar cartões. Exige
  as regras de `firestore.rules` a partir da 2.4.0 (o documento é de leitura pública, mas só abre com a chave; só o
  dono grava). Sem login, "Copiar para o Claude" gera o relatório para colar na conversa.
- **Plano**: com “Usar os flashcards do app” ligado, as revisões da semana são conferidas pelos cartões daqui (mesma
  associação aula → baralho de Dados → Anki), a leitura do Anki fica desligada e o cartão **Hoje** mostra os
  flashcards do dia e reserva tempo para os que não estão nas revisões do plano.
- **Sincronização**: com a conta conectada, notas, respostas e imagens vão para o Firestore da sua conta. Cada
  aparelho grava as próprias respostas em documentos separados, então dois aparelhos usados no mesmo dia não se
  sobrescrevem. As imagens ficam no Firestore (sem Cloud Storage, que exigiria o plano pago); o plano gratuito guarda
  1 GiB no total, e o app avisa se as imagens passarem de 700 MB.
- **Backup**: Ajustes → Exportar cartões (JSON, sem as imagens) e Restaurar cartões. Restaurar soma ao que já
  existe: notas mais recentes e respostas não são apagadas; as imagens vêm da nuvem.

## Registro de questões

Ao concluir questões ou uma revisão, toque em **acertos** no item concluído e informe feitas, acertos e banca.
A aba **Mapa** mostra o acerto por grande área e por banca, e o acumulado de cada tema; dá para registrar também
um bloco avulso. **Dados → Questões** exporta tudo em CSV.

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

**Desempenho (2.8.1).** Medido com os 2.872 cartões dos lotes e o histórico de respostas simulado até a época da
prova (27 mil respostas), num navegador com a CPU limitada a 1/4 (celular médio), a 2.8.1 abre a tela cerca de
0,1 s antes, mostra os flashcards de hoje até 0,2 s antes e responde a um cartão em ~50 ms (eram ~160 ms, com picos de
250 ms). Para isso: o estado de cada cartão só é refeito quando as respostas dele mudam; o vencimento calculado fica
guardado no aparelho para a próxima abertura; durante a sessão de estudo, o que fica por baixo (aba Cartões, plano,
gráfico) espera a sessão fechar para se atualizar; e a página carrega o código compactado (`app.min.js`).

**Ortopedia Pediátrica (2.8.2).** O baralho novo dos lotes de 22/12 (slug `ortopedia-pediatrica`) fica ligado às
aulas Ortopedia I e II, como o de Ortopedia. A ligação dos baralhos dos lotes às aulas é refeita uma vez sempre que o
mapa `AULAS_DOS_LOTES` muda, mesmo com os lotes já importados (só os baralhos dos lotes; o resto fica como está).

**Código em módulos e Firebase 13 (3.0).** O código-fonte passou de 2 arquivos grandes para 18 módulos (ver
Estrutura), juntados no mesmo arquivo compilado: a divisão em si não muda nada no app (conferido: o `app.min.js` saiu idêntico byte a byte). A biblioteca
do Firebase passou da 10.14.1 para a 13.3.0 (correções no login com Google por janela, na sessão guardada e no
Safari/iOS). Ela é carregada de `https://www.gstatic.com/firebasejs/<versão>/`: para voltar à anterior, trocar
`FB_VER` em `fonte/04-sync-plano.jsx` e `FB` em `sw.js`.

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
- Marcações diferentes feitas em dois aparelhos offline são **combinadas**. Se o **mesmo campo** for alterado
  nos dois antes de sincronizar, vale a alteração feita por último (pelo horário dela, não pelo do envio).
  Um aparelho com o relógio muito errado pode fazer valer a alteração errada: mantenha a hora automática.
- Um aparelho ainda numa versão anterior à 2.2 continua mandando o que marca para a nuvem, mas não recebe o que
  os aparelhos na 2.2 marcam. Atualize todos (aviso *Nova versão disponível*).
- Apagar os dados do navegador ou desinstalar o app remove a cópia local. Com login feito, basta entrar de novo
  para recuperar tudo da nuvem.
- Flashcards: a edição de uma mesma nota em dois aparelhos antes de sincronizar fica com a versão salva por último.
  Respostas nunca se perdem (cada aparelho grava as suas). Num aparelho novo, as imagens são baixadas em segundo
  plano depois das notas; até lá, o cartão mostra o nome da imagem.
- Áudio dos cartões do Anki ([sound:]) e o campo de digitar a resposta ({{type:}}) não são usados.

## Estrutura

| Arquivo | Função |
|---|---|
| `index.html`, `app.min.js` | o aplicativo (a página carrega o `app.min.js`, compactado) |
| `app.js` | o mesmo código, legível (para conferir e para os testes); `node fonte/build.js` gera os dois |
| `vendor/react.js` | biblioteca React 19.2.6 (compactada), incluída para funcionar offline |
| `roteiros/roteiros.json` | roteiros dos rodízios do internato, lidos pelo app sem versão nova |
| `vendor/anki-leitor.js`, `vendor/sql-wasm.*` | leitura da coleção do Anki no próprio aparelho (sql.js 1.12) |
| `sw.js` | funcionamento offline e controle de versões |
| `version.json` | versão publicada (usada para detectar atualizações) |
| `firebase-config.js` | configuração do seu projeto Firebase |
| `firestore.rules` | regras de segurança (colar no console, não precisa estar no GitHub) |
| `.github/workflows/avaliacoes.yml`, `.github/copiar_avaliacoes.py` | cópia horária do relatório de avaliações para o ramo `avaliacoes` |
| `.github/publicar_lotes.mjs`, `.github/lotes_v2.mjs` | conferência e publicação dos lotes do Claude (tarefa de segunda) e geração de `lotes/v2` |
| `lotes/`, `lotes/v2/` | lotes de cartões cifrados: o formato da conversa de flashcards e o que o app 3.0 baixa |
| `manifest.webmanifest`, `icons/` | nome e ícones do app instalado |
| `fonte/` | código-fonte em módulos, juntados em ordem de nome pelo `build.js` (desde a 3.0): `01-base` (versão, cronograma, bônus, curso), `02-internato` (rodízios, roteiros, minutos por dia), `03-motor` (alocação semanal), `04-sync-plano` (Firebase do plano), `05-anki`, `06-importador`, `07-app` (o componente principal), `08`–`10` telas (Semana, Plano/Mapa/Bônus, Dados), `11-interface` (peças comuns), `12`–`18` flashcards (base, estado, sincronização, importação, lotes, sessão, aba); `fsrs.js` com o ts-fsrs 5.4.2, licença MIT |
