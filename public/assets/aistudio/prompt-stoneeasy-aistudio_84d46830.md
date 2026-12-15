Construa, no modo Build do Google AI Studio, um app web PWA chamado "StoneEasy", para emissão de pedidos (romaneios) de chapas de granito, quartzo, lâminas e mármore. Responda sempre em português.

Ative a integração do Firebase (Cloud Firestore e Authentication) neste projeto. Não use placeholders como "// resto do código" e não invente dados reais (CNPJ, IE, endereço, razão social): use "PREENCHER" quando faltar. Eu não sou programador: explique em português simples qualquer passo que eu precise fazer fora daqui.

## 1. Objetivo
- Um único app web, instalável como PWA em iPhone (Safari), Android (Chrome) e Windows/Mac (Chrome ou Edge).
- Funciona offline. Pedidos feitos sem internet sincronizam ao voltar a conexão.
- Atende várias empresas com o mesmo app e o mesmo projeto Firebase. Cada empresa tem seus dados, clientes, materiais, pedidos, numeração e usuários.


## 2. Stack e restrições
- Use a stack web que o Google AI Studio preferir, mantendo o código organizado em módulos separados (ver seção 3).
- Banco de dados: Cloud Firestore pela integração do Firebase. Sem Cloud Functions: tudo roda no aparelho, com regras de segurança no Firestore.
- Login: **e-mail e senha** (Firebase Authentication). NÃO use o login com Google. Eu ativo o provedor "E-mail/senha" no console do Firebase; avise quando for a hora.
- Ative a persistência offline do Firestore (cache local com suporte a várias abas) para o app funcionar sem internet.
- PDF no aparelho com jsPDF e jspdf-autotable (versões estáveis, como pacotes do projeto).
- Consulta de CNPJ: `https://brasilapi.com.br/api/cnpj/v1/{cnpj}` (campos: razao_social, descricao_tipo_de_logradouro, logradouro, numero, complemento, bairro, municipio, uf, cep, ddd_telefone_1, email). Monte o endereço com esses campos. Trate erro de rede e CNPJ inválido sem travar o formulário. A inscrição estadual é digitada à mão (não há API aberta do Sintegra).
- As regras de segurança da seção 9 devem ficar no arquivo `firestore.rules` do projeto e ser mantidas exatamente assim a cada alteração futura. Não as substitua por regras próprias.

## 3. Organização do código
Separe, em arquivos próprios: cálculo puro (sem Firebase), acesso ao Firestore, geração do PDF, tela de comissões e as telas/rotas. Inclua também um arquivo de índices do Firestore com este índice composto, necessário para a lista de pedidos do vendedor e para as comissões:
```json
{
  "indexes": [
    {
      "collectionGroup": "pedidos",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "vendedorUid", "order": "ASCENDING" },
        { "fieldPath": "emissao", "order": "DESCENDING" }
      ]
    }
  ],
  "fieldOverrides": []
}
```
Se a plataforma não aplicar o índice sozinha, me avise e me diga como criá-lo no console do Firebase.

## 4. Perfis e permissões
- **superadmin** (o dono do sistema): cria empresas e convida o dono de cada uma. Não lê pedidos nem clientes de empresas. Não tem `empresaId`.
- **dono** (dono de uma empresa): tudo da própria empresa. Edita materiais e a empresa, convida vendedores, vê todos os pedidos e o painel.
- **vendedor**: cria pedidos e clientes da própria empresa. Vê só os pedidos que criou. Clientes são compartilhados na empresa. Não edita materiais. Só edita um pedido enquanto ele não tiver número.
- A restrição de "vendedor só vê os próprios pedidos" precisa estar nas regras do Firestore (seção 9), não só na tela.
- Um e-mail pertence a uma única empresa.
- Menus:
  - superadmin: Empresas.
  - vendedor: Pedidos, Novo pedido, Clientes, Comissões.
  - dono: Pedidos, Novo pedido, Clientes, Materiais, Painel, Comissões, Empresa.


## 5. Modelo de dados (Firestore)
- `usuarios/{uid}`: `perfil` ('superadmin' | 'dono' | 'vendedor'), `empresaId` (ausente no superadmin), `ativo` (bool), `nome`, `email`, `comissaoPct` (número, % padrão do vendedor, 0 a 100).
- `convites/{email}` (email em minúsculas como ID): `empresaId`, `perfil`, `criadoEm`.
- `empresas/{eid}`: `nome` (nome fantasia, usado no cabeçalho), `razaoSocial`, `cnpj` (só dígitos), `endereco`, `cidade`, `uf`, `cep`, `fone`, `ie`, `email`, `logo` (data URL PNG), `mostrarLogo` (bool, padrão true), `logoAlturaCm` (número, padrão 2.5), `criadoEm`.
- `empresas/{eid}/config/numeracao`: `{ ultimo: número }`.
- `empresas/{eid}/clientes/{id}`: `nome`, `cnpj`, `ie`, `endereco`, `cidade`, `uf`, `cep`, `fone`, `contato`, `email`.
- `empresas/{eid}/materiais/{id}`: `tipo` ('granito' | 'quartzo' | 'lâmina' | 'mármore'), `nome` (nome da pedra), `precoM2` (reais), `descPadraoCm` (0, 3, 4 ou 5).
- `empresas/{eid}/pedidos/{id}`:
  - `numero`: null até sincronizar, depois número inteiro.
  - `vendedorUid`, `vendedorNome`, `emissao` (AAAA-MM-DD), `saida`, `hora`.
  - `cliente`: cópia dos dados do cliente no momento da emissão.
  - `itens`: lista de `{ qtd, material, tipo, esp (cm), largura (m), altura (m), descCm, precoM2 }`.
  - `extras`: `{ desconto, ipi, seguro, frete, outros }`, em centavos.
  - `financeiro`: lista de `{ doc, numero, dias, vencimento (AAAA-MM-DD), valorCent }`.
  - `motorista`, `placa`, `obs`.
  - `totais`: `{ qtd, m2BrutoCent, m2LiqCent, total }`.
  - `comissaoPct` (% usada neste pedido), `comissaoCent` (valor calculado na emissão).
  - `status`: 'emitido' | 'cancelado'. `criadoEm`.


## 6. Fluxos

### 6.1 Entrada, primeiro acesso e convites
- Login com e-mail e senha (Firebase Auth). Link "Esqueci a senha" usa `sendPasswordResetEmail`.
- "Primeiro acesso": cria a conta com e-mail e senha e envia `sendEmailVerification`. Só entra depois de confirmar o e-mail.
- Ao entrar, `onAuthStateChanged` faz:
  1. Sem usuário: tela de login.
  2. Não verificado: tela "Confirme seu e-mail" com botões "Já confirmei" (recarrega o usuário) e "Reenviar".
  3. Sem `usuarios/{uid}`: tenta criar a partir de `convites/{email}` (batch: cria `usuarios/{uid}` com `empresaId`, `perfil` e `ativo: true`, e apaga o convite). Se não houver convite, mostra "Você precisa de um convite para acessar." e, logo abaixo, "Seu código de acesso (UID): ..." com o UID do usuário e um botão "Copiar". Isso serve para criar o primeiro superadmin (ver 6.10).
  4. `ativo == false`: mostra aviso de acesso desativado.
  5. Superadmin: vai para Empresas.
  6. Dono cuja empresa não tem `cnpj`: é levado para Empresa para completar o cadastro.
  7. Demais: vai para Pedidos.
- O título do cabeçalho mostra o nome da empresa do usuário. Para o superadmin, mostra "StoneEasy".
- Convites: o dono convida vendedores pelo e-mail em Empresa (cria `convites/{email}` com perfil 'vendedor'). Lista convites pendentes com opção de cancelar. Lista usuários da empresa com opção de ativar ou desativar.

### 6.2 Empresas (superadmin)
- Tela Empresas: formulário com CNPJ (Buscar CNPJ), razão social, nome fantasia, endereço, cidade, UF, CEP, fone, IE, e-mail, logo (upload com `prepararLogo`, ver 6.9), altura do logo em cm, "mostrar logo", número inicial opcional (vazio = 0) e e-mail do dono.
- Botão "Criar empresa": gera o ID (slug do nome sem acento + 4 caracteres aleatórios) e grava em batch: `empresas/{eid}`, `empresas/{eid}/config/numeracao` com `{ ultimo: inicial }` e `convites/{emailDono}` com perfil 'dono'.
- O número inicial é o ÚLTIMO número já usado. Para continuar a numeração do sistema anterior da DLI GRANITOS, cujo último pedido foi o 4859, informe 4859 e o primeiro pedido do StoneEasy sai como 0004860. Coloque uma dica no campo explicando isso.
- Lista as empresas existentes. Não há botão de excluir empresa (apagar é pelo console).

### 6.3 Numeração (automática, sequencial, por empresa)
- O primeiro pedido de uma empresa com inicial 0 sai como 0000001.
- Ninguém digita o número do pedido, nem o dono.
- O pedido é gravado com `numero: null` imediatamente (sem esperar o servidor). Depois roda `numerarPendentes()`:
  - Para cada pedido com `numero == null`, em ordem de `criadoEm`, faz uma transação: lê `config/numeracao`, define `numero = ultimo + 1`, grava `ultimo + 1` e atualiza o pedido.
  - Roda ao salvar um pedido, ao entrar no app e ao evento `window.online`.
- Pedido sem número mostra "(aguardando nº)" na tela e no PDF.

### 6.4 Clientes
- Lista com busca por nome ou CNPJ. Cadastro e edição. Exclusão só para o dono.
- Ao digitar o CNPJ, consulta a BrasilAPI e preenche razão social (como nome), endereço, cidade, UF, CEP, fone e e-mail. A IE é digitada.
- No pedido, o campo de cliente autocompleta por nome ou CNPJ. Ao escolher, copia os dados para o pedido (`cliente`).

### 6.5 Materiais (só dono edita)
- Lista e cadastro: tipo (select: granito, quartzo, lâmina, mármore), nome da pedra, preço padrão por m² (reais), desconto padrão (select: 0, 3, 4 ou 5 cm, mostrando "sem desconto" para 0).
- Listagem no formato: `Verde Ubatuba · R$ 21,00/m² · desc. 3 cm`.
- Vendedor não vê a tela de edição (pode apenas usar o autocompletar no pedido).

### 6.6 Pedido (Novo pedido e edição)
- Cabeçalho: vendedor (automático), emissão (hoje), saída (hoje), hora (agora).
- Cliente: autocompletar (6.4).
- Itens (lista editável, botão para adicionar e remover):
  - Quantidade (inteiro).
  - Material: autocompletar a partir do cadastro. Ao escolher, preenche tipo, preço e desconto padrão. Pode ser texto livre.
  - Acabamento (texto, padrão "POLIDO").
  - Espessura em centímetros (número, ex.: 2).
  - Largura e altura em metros (3 casas, ex.: 3,080).
  - "Desconto (cm)": select com 0, 3, 4 ou 5 (rótulo "sem desconto" para 0). Pode ser alterado por item.
  - Preço por m² (editável pelo vendedor).
- Extras em reais, com rótulos exatos: "Desconto (R$)", "IPI", "Seguro", "Frete", "Outros". Internamente em centavos.
- Financeiro: lista de parcelas, cada uma com doc (select: Boleto, Dinheiro, PIX, Cheque, Cartão, Duplicata, Transferência, Permuta), dias, vencimento (editável; sugestão = emissão + dias) e valor. Botão para adicionar parcelas. Mostra a soma e alerta se não bater com o total.
- Observações (texto), motorista, placa.
- Comissão (%): campo preenchido com `comissaoPct` do usuário (ver 6.7), editável neste pedido. Valida entre 0 e 100.
- Resumo ao vivo: quantidade, m² bruto, m² líquido, subtotal, total.
- Ao salvar:
  - Valida os itens e o descCm (deve ser 0, 3, 4 ou 5).
  - Grava `comissaoPct` e `comissaoCent = Math.round(total * pct / 100)`, com `total` incluindo extras.
  - Grava `numero: null` e chama `numerarPendentes()`.
  - Oferece "Gerar PDF" e abre a tela do pedido.
- Pedido com número não pode ser editado pelo vendedor. Só o dono pode cancelá-lo (`status: 'cancelado'`). Para corrigir, o vendedor cria outro pedido.
- Lista de pedidos:
  - Vendedor: `where('vendedorUid', '==', uid)`, ordenado por emissão decrescente.
  - Dono: todos da empresa.
  - Colunas: número, data, cliente, total, status. Clique abre o pedido, com botão para gerar o PDF de novo.

### 6.7 Comissões (vendedor e dono)
- Campo "Minha comissão padrão (%)" com botão Salvar. Grava `comissaoPct` em `usuarios/{uid}`. Esse valor vira sugestão em novos pedidos. Mudar não altera pedidos antigos.
- Filtro por período (De/Até, padrão: início do mês até hoje) e botão "Atualizar".
- Resumo: quantidade de pedidos, total vendido e total de comissão (exclui cancelados).
- Tabela de pedidos: emissão, número, cliente, (vendedor, só para o dono), total, %, comissão.
- Dono: também tabela por vendedor (pedidos, vendas, comissão), ordenada pela comissão decrescente.
- Botão "Baixar CSV" (separador ';', BOM UTF-8, aspas nos campos de texto).
- Vendedor só recebe os próprios pedidos da consulta. Dono consulta todos.
- Pedidos antigos sem `comissaoCent` usam `total * comissaoPct / 100`. Sem `comissaoPct`, aparecem como "—" e zero.

### 6.8 Painel do dono
- Período (De/Até, padrão mês atual até hoje) e agrupamento por Vendedor, Cliente ou Material.
- Colunas: Grupo, Pedidos, m² líq., Total R$. Ordenado por valor decrescente.
- Painel conta apenas pedidos não cancelados.

### 6.9 Empresa (dono) e logo
- Formulário com os campos de `empresas/{eid}` (exceto criadoEm).
- Logo: upload de arquivo PNG ou JPEG, com prévia.
- Campo "Mostrar logo no romaneio" (checkbox) e "Altura do logo (cm)" (número, 0,5 a 6, padrão 2,5).
- Seção de convites e usuários (6.1).
- A função de logo é esta. Substitui qualquer leitura simples de imagem:
  - Carrega a imagem, reduz para no máximo 500 px no maior lado.
  - Cor de fundo = cor do pixel do canto superior esquerdo. Pixels com diferença máxima de 18 nos canais RGB viram transparentes.
  - Recorta a área com conteúdo, com 4 px de folga.
  - Devolve `toDataURL('image/png')`.
  - Se não achar conteúdo, lança erro "Não foi possível identificar o logo nesta imagem."

### 6.10 Criação do primeiro superadmin (feita uma vez, à mão, pelo console)
O app não consegue criar o primeiro superadmin sozinho, porque só um superadmin cria convites. Inclua estas instruções no final da sua resposta, passo a passo:
1. Publicar o app (Share > Publish) com as regras da seção 9 já aplicadas e o provedor "E-mail/senha" ativado.
2. Abrir o app, tocar em "Primeiro acesso", criar a conta com o e-mail do dono do sistema e confirmar o e-mail pelo link recebido.
3. Entrar no app. Vai aparecer "Você precisa de um convite" com o código de acesso (UID). Copiar o UID.
4. No console do Firebase, abrir Firestore Database, criar a coleção `usuarios`, e um documento com ID igual ao UID copiado e os campos: `perfil` = "superadmin" (texto), `ativo` = true (booleano), `nome` (texto) e `email` (texto, o mesmo e-mail). Não criar o campo `empresaId`.
5. Recarregar o app. Ele abre em Empresas, onde se cadastra a primeira empresa (DLI GRANITOS, número inicial 4859) e o e-mail do dono dela.


## 7. Cálculo (módulo de cálculo puro; use exatamente estas fórmulas, convertendo para a linguagem do projeto se preciso)

Todo o cálculo é em inteiros: milímetros e centavos. Não altere as fórmulas.

```js
export const DESCONTOS_CM = [0, 3, 4, 5];

export const descCmValido = v => DESCONTOS_CM.includes(Number(v));

export const opcoesDescCm = (sel = 0) =>
  DESCONTOS_CM.map(d =>
    `<option value="${d}" ${Number(sel) === d ? 'selected' : ''}>${d === 0 ? 'sem desconto' : d + ' cm'}</option>`
  ).join('');

const mm = m => Math.round(Number(m) * 1000);

export function calcularItem({ qtd, largura, altura, descCm, precoM2 }) {
  const q = Math.round(Number(qtd)) || 0;
  const brutoL = mm(largura);
  const brutoH = mm(altura);
  const d = Number(descCm) || 0;
  const liqL = brutoL - d * 10;
  const liqH = brutoH - d * 10;
  const m2ChapaCent = Math.round((liqL * liqH) / 10000);
  const m2LiqCent = q * m2ChapaCent;
  const m2BrutoMM2 = q * brutoL * brutoH;
  const precoCent = Math.round(Number(precoM2) * 100);
  const totalCent = Math.round((m2LiqCent * precoCent) / 100);
  return { qtd: q, brutoL, brutoH, liqL, liqH, m2ChapaCent, m2LiqCent, m2BrutoMM2, precoCent, totalCent };
}

export function calcularPedido(itens, extras = {}) {
  const linhas = itens.map(calcularItem);
  const qtd = linhas.reduce((s, l) => s + l.qtd, 0);
  const m2BrutoCent = Math.round(linhas.reduce((s, l) => s + l.m2BrutoMM2, 0) / 10000);
  const m2LiqCent = linhas.reduce((s, l) => s + l.m2LiqCent, 0);
  const subtotal = linhas.reduce((s, l) => s + l.totalCent, 0);
  const ex = k => Math.round(Number(extras[k]) || 0);
  const total = subtotal - ex('desconto') + ex('ipi') + ex('seguro') + ex('frete') + ex('outros');
  return { linhas, qtd, m2BrutoCent, m2LiqCent, subtotal, total };
}

export const fmtMM = n => (n / 1000).toFixed(3).replace('.', ',');
export const fmtCent = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
```

Regra do desconto: N cm sai uma vez na largura e uma vez na altura. Exemplo: 3,000 x 2,000 com 5 cm fica 2,950 x 1,950.


## 8. PDF

- Gerado no aparelho, em A4 (jsPDF, unidade mm). Nunca enviado ao servidor.
- Função `gerarPDF(pedido, totais, empresa)`. Os dados da empresa vêm de `empresas/{eid}`. Não há nome nem logo fixos no código.
- Constante `AVISO_ATIVO = true` (pode ser desligada) e o texto do aviso, exatamente:
  "O Mármore e o Granito por sua própria natureza estão sujeitos a variações de cor, tonalidades, desenhos e veios e por estas formações naturais não poderão ser recusados ou devolvidos."
- Margens de 10 mm. Largura útil de 190 mm. Quebra de página acima de 280 mm.
- Título centralizado no topo com o nome fantasia da empresa (fonte 14, negrito). Abaixo, em fonte 7,5: linha com razão social, CNPJ formatado e IE; depois endereço, cidade/UF, CEP, fone e e-mail (quebra de linha se precisar).
- Cabeçalho do pedido em caixa de 190 mm, dividida em duas colunas (58 mm à esquerda, para o logo):
  - Logo: só se `mostrarLogo !== false` e houver logo. Altura = `logoAlturaCm` x 10 mm (padrão 25 mm). Largura proporcional, no máximo 52 mm. Centralizado na coluna. Use PNG ou JPEG conforme o início da data URL.
  - Direita: "PEDIDO Nº" + número com 7 dígitos (ou "(aguardando nº)"), depois "Vendedor: nome", depois "Emissão: dd/mm/aaaa   Saída: dd/mm/aaaa   Hora: hh:mm".
- Tabela do cliente (grade, 6 linhas, 4 colunas): Cliente, Endereço, Cidade, CNPJ/CPF, Fone/Fax, E-mail. Na direita: Insc. Est., CEP, UF, Contato I, Contato II. Rótulos em negrito.
- Tabela de itens (grade). Cabeçalho repete em cada página. Colunas com larguras em mm:
  - PCs (11, centro, 3 dígitos), MATERIAL (40), TIPO (25), ESP (cm) (13, centro), MED.BR. (25, centro, "3,000 x 2,020"), MED.LIQ. (25, centro), MTS (16, direita, 3 casas: m² líquido da linha), UNIT. (15, direita), TOTAL (20, direita).
  - MTS: m² líquido da linha = qtd x liqL x liqH / 1.000.000, com 3 casas decimais, vírgula.
  - Linha de rodapé: quantidade total (3 dígitos) e, em uma célula mesclada à direita, "M2 / M3 / ML Bruta" + m² bruto (2 casas) e "M2 / M3 / ML Líq." + m² líquido (2 casas). Na última coluna, o subtotal.
- Totais (tabela sem grade, 80 mm, alinhada à direita): Desc.:, IPI:, Seguro:, Frete.:, Outros: e Total: (em negrito). Todos com duas casas e vírgula.
- Quadro Financeiro (grade): cabeçalho mesclado "FINANCEIRO", depois colunas Doc, Número, Dias, Vencimento, Valor. Número da parcela = número do pedido + "-" + índice (ex.: 0004465-1), ou o número salvo. Rodapé com a soma das parcelas.
- Observações (grade): cabeçalho "OBSERVAÇÕES" e área de texto com altura mínima de 14 mm.
- Aviso (se `AVISO_ATIVO`): fonte 7, texto justificado à esquerda, largura total.
- Bloco de assinatura: "Confirmação do Orçamento / Pedido" (negrito, centro à esquerda) e "Data: ____/____/______". Abaixo: "Nome Legível: ______" e "Assinatura: ______". Depois "Motorista: ___" e "Placa: ___". Por último, duas linhas: "Liberação Comercial: Aguardando Liberação.." e "Liberação Financeira: Aguardando Liberação..".
- Rodapé de cada página: "Página X/Y", alinhado à direita, fonte 7.
- Não mostrar comissão no PDF.
- Saída: se `navigator.canShare({ files })` existir, usar `navigator.share` com o arquivo `pedido-{numero}.pdf` (ou `pedido-aguardando.pdf`). Se o usuário cancelar, não fazer nada. Se não houver suporte, baixar com `doc.save`.

Exemplo de referência para testar o layout: pedido nº 0004465, empresa emissora DLI GRANITOS, cliente MSC GRANITOS LTDA (CNPJ 43.091.981/0001-32, IE 083.800.94-8, Cachoeiro de Itapemirim/ES, CEP 29314-045), 5 chapas PRETO SÃO GABRIEL, POLIDO 2 LADOS, esp 2 cm, bruto 3,000 x 2,020, desconto 3 cm, R$ 21,00/m², total R$ 620,55, m² bruto 30,30, m² líquido 29,55, financeiro PERMUTA, parcela 0004465-1, vencimento 05/05/2025, valor 620,55. Esses dados são só para teste, e os nomes MSC e DLI não devem aparecer fixos no código.


## 9. Regras do Firestore (`firestore.rules`, use exatamente este arquivo)

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function me() {
      return get(/databases/$(database)/documents/usuarios/$(request.auth.uid)).data;
    }
    function logado() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && exists(/databases/$(database)/documents/usuarios/$(request.auth.uid))
        && me().get('ativo', false) == true;
    }
    function superadmin() {
      return logado() && me().perfil == 'superadmin';
    }
    function membro(eid) {
      return logado() && me().get('empresaId', '') == eid;
    }
    function dono(eid) {
      return membro(eid) && me().perfil == 'dono';
    }
    function numeracaoDe(eid) {
      return exists(/databases/$(database)/documents/empresas/$(eid)/config/numeracao)
        ? get(/databases/$(database)/documents/empresas/$(eid)/config/numeracao).data.ultimo
        : 0;
    }
    function pctOk(d) {
      return !('comissaoPct' in d) || (d.comissaoPct is number && d.comissaoPct >= 0 && d.comissaoPct <= 100);
    }

    match /usuarios/{uid} {
      allow read: if request.auth != null && (
        request.auth.uid == uid
        || superadmin()
        || (logado() && dono(resource.data.empresaId)));
      allow create: if request.auth != null
        && request.auth.token.email_verified == true
        && exists(/databases/$(database)/documents/convites/$(request.auth.token.email))
        && get(/databases/$(database)/documents/convites/$(request.auth.token.email)).data.empresaId == request.resource.data.empresaId
        && get(/databases/$(database)/documents/convites/$(request.auth.token.email)).data.perfil == request.resource.data.perfil
        && request.resource.data.ativo == true;
      allow update: if superadmin()
        || (logado() && request.auth.uid == uid
            && request.resource.data.empresaId == resource.data.empresaId
            && request.resource.data.perfil == resource.data.perfil
            && request.resource.data.ativo == resource.data.ativo)
        || (logado() && dono(resource.data.empresaId)
            && request.resource.data.empresaId == resource.data.empresaId
            && request.resource.data.perfil == resource.data.perfil);
      allow delete: if false;
    }

    match /convites/{email} {
      allow read: if request.auth != null && (
        request.auth.token.email == email
        || superadmin()
        || (logado() && dono(resource.data.empresaId)));
      allow create: if (superadmin() && request.resource.data.perfil == 'dono')
        || (logado() && dono(request.resource.data.empresaId)
            && request.resource.data.perfil == 'vendedor');
      allow update: if false;
      allow delete: if request.auth != null && (
        request.auth.token.email == email
        || superadmin()
        || (logado() && dono(resource.data.empresaId)));
    }

    match /empresas/{eid} {
      allow read: if superadmin() || membro(eid);
      allow create: if superadmin();
      allow update: if superadmin() || dono(eid);
      allow delete: if false;

      match /config/numeracao {
        allow read: if superadmin() || membro(eid);
        allow create: if superadmin() || dono(eid);
        allow update: if superadmin()
          || (dono(eid) && request.resource.data.ultimo >= resource.data.ultimo)
          || (membro(eid) && request.resource.data.ultimo == resource.data.ultimo + 1);
        allow delete: if false;
      }

      match /clientes/{id} {
        allow read, create, update: if membro(eid);
        allow delete: if dono(eid);
      }

      match /materiais/{id} {
        allow read: if membro(eid);
        allow write: if dono(eid);
      }

      match /pedidos/{id} {
        allow read: if dono(eid)
          || (membro(eid) && resource.data.vendedorUid == request.auth.uid);
        allow create: if membro(eid)
          && request.resource.data.vendedorUid == request.auth.uid
          && request.resource.data.numero == null
          && pctOk(request.resource.data);
        allow update: if (
            dono(eid)
            || (membro(eid) && resource.data.vendedorUid == request.auth.uid && resource.data.numero == null)
          )
          && request.resource.data.vendedorUid == resource.data.vendedorUid
          && pctOk(request.resource.data)
          && (resource.data.numero == null
              ? (request.resource.data.numero == null
                 || request.resource.data.numero == numeracaoDe(eid) + 1
                 || dono(eid))
              : request.resource.data.numero == resource.data.numero);
        allow delete: if dono(eid);
      }
    }
  }
}
```

Observações para o código que usa essas regras:
- Vendedor lista pedidos com `where('vendedorUid', '==', uid)`. Sem esse filtro, a consulta é negada.
- A numeração usa transação. O número é atribuído só ao pedido com `numero == null`, com valor `ultimo + 1`.
- Depois de numerado, o vendedor não consegue mais alterar o pedido. Só o dono pode, para cancelar.
- A consulta do vendedor (vendedorUid igual, ordenada por emissão) e a de comissões (vendedorUid igual, emissão entre duas datas) usam o índice de `firestore.indexes.json`.


## 10. Testes (arquivo de testes do cálculo)

Se o ambiente permitir rodar testes, crie e rode estes casos. Se não permitir, valide os valores manualmente e me mostre o resultado:
- 20 chapas de 3,080 x 2,040, desconto 3 cm, R$ 21,00/m²: liqL = 3050, liqH = 2010, m² líquido = 122,60 (`m2LiqCent` 12260), m² bruto = 125,66 (`m2BrutoCent` 12566), total = 257460.
- Mesmo pedido com extras `{ desconto: 1000, frete: 5000 }`: total = 257460 - 1000 + 5000 = 261460.
- Modelo 4465: 5 chapas de 3,000 x 2,020, desconto 3 cm, R$ 21,00/m²: total = 62055, m² líquido = 2955, m² bruto = 3030.
- Para cada desconto em [0, 3, 4, 5], com chapa 3,000 x 2,000: liqL = 3000 - d*10 e liqH = 2000 - d*10.

Mostre o resultado dos testes ao final.


## 11. PWA e visual
- Nome do app: "StoneEasy" (nome e nome curto). Cor do tema #1E7B4A, fundo branco, idioma pt-BR, exibição "standalone".
- Instalável no iPhone (Safari, "Adicionar à Tela de Início"), Android e Windows. Inclua manifesto, ícones e a tag de ícone para iPhone.
- Ícone: quadrado verde (#1E7B4A) com uma chapa branca arredondada e dois riscos diagonais verdes (como um desenho de pedra polida).
- Funcionamento offline: cache dos arquivos do app e persistência do Firestore (seção 2). Se algo do offline não for possível nesta plataforma, me diga claramente o que ficou de fora.
- Visual simples, mobile first, botões verdes (#1E7B4A), tabelas com bordas finas e números alinhados à direita.

## 12. Publicação
- Não faça deploy sozinho. Eu publico pelo botão Share > Publish do Google AI Studio.
- Antes de eu publicar, mostre as regras do Firestore que estão no projeto para eu conferir se são as da seção 9.
- Depois de publicado, diga o que eu devo fazer no console do Firebase: ativar o provedor "E-mail/senha" em Authentication (Sign-in method), conferir o domínio autorizado do endereço publicado, e seguir a seção 6.10 para criar o primeiro superadmin.

## 13. Decisões tomadas (confirme e avise se for mudar)
- Espessura (ESP) em centímetros.
- Desconto em cm por item, com padrão no cadastro do material (0, 3, 4 ou 5).
- Comissão calculada sobre o total com extras.
- Clientes compartilhados na empresa; pedidos privados por vendedor.
- Aviso do granito ativado (`AVISO_ATIVO = true`).
- Vencimento editável, sugerido por emissão + dias.
- Sem código de cliente e sem campos de frete (peso, tonelada, NF) nesta versão.
- Número inicial da DLI GRANITOS: 4859 (primeiro pedido do StoneEasy sai como 0004860).


## 14. Ordem de entrega
Faça em etapas e pare ao fim de cada uma para eu conferir:
1. Cálculo, testes e modelo de dados.
2. Login (e-mail e senha), convites, perfis e as regras da seção 9.
3. Clientes (com consulta de CNPJ), materiais e empresa.
4. Pedido, numeração e lista de pedidos.
5. PDF.
6. Comissões, painel do dono e acabamento do PWA.
