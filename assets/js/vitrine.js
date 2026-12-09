/* LINOVÉ — ponte com o sistema de vendas (Firebase).
   Lê a vitrine pública (produtos marcados "Mostrar no site", só com o que tem estoque)
   e envia os pedidos do carrinho para a tela "Pedidos do site" do sistema. */
/* Usa o Firebase "compat" (script comum, sem módulo): assim o site também funciona
   aberto direto do arquivo, não só por servidor. */
(function () {

/* ---------- Constantes ---------- */
const LOJA_ID = 'linove';
const NOME_APP = 'linove-site';
const ORDEM_TAMANHOS = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'G1', 'G2', 'G3', 'UN'];
const SEPARADOR_COR = '/';
const SEM_COR = '';
const COR_CARTAO = { preto: '#141417', branco: '#e8e8ea', cinza: '#6b6b70', vinho: '#5a1426', azul: '#1f3a68', verde: '#2e4a2e', bege: '#cdbb9b', marrom: '#5a3b26', vermelho: '#8e1b1b', rosa: '#d79bb0', amarelo: '#d9b43a' };
const MAXIMO_ITENS = 30;

const banco = firebase.initializeApp(window.configuracaoFirebase, NOME_APP).firestore();

/* ---------- Leitura da vitrine ---------- */
function partesDaVariacao(chave) {
  const [tamanho, ...cor] = String(chave).split(SEPARADOR_COR);
  return { tamanho, cor: cor.join(SEPARADOR_COR) };
}

function ordenarTamanhos(lista) {
  const posicao = (t) => (ORDEM_TAMANHOS.indexOf(t) < 0 ? ORDEM_TAMANHOS.length : ORDEM_TAMANHOS.indexOf(t));
  return lista.sort((a, b) => posicao(a) - posicao(b));
}

const normalizar = (texto) => String(texto || '').trim().toLowerCase();

/** Tamanhos de uma cor com estoque (ou todos, se não controla estoque). Compara cor sem ligar para maiúscula/espaço. */
function tamanhosDaCor(produto, cor) {
  const disponiveis = {};
  Object.entries(produto.estoque || {}).forEach(([chave, quantidade]) => {
    const partes = partesDaVariacao(chave);
    if (normalizar(partes.cor) !== normalizar(cor)) return;
    if (produto.controlaEstoque && !(Number(quantidade) > 0)) return;
    disponiveis[partes.tamanho] = { variacao: chave, maximo: produto.controlaEstoque ? Number(quantidade) : Infinity };
  });
  return disponiveis;
}

function corDoCartao(cor) {
  return COR_CARTAO[normalizar(cor)] || COR_CARTAO.preto;
}

/** Cores cadastradas + cores que só aparecem nas chaves do estoque (não some peça por diferença de cadastro). */
function coresDoProduto(produto) {
  const cores = [...(produto.cores || [])].map((c) => String(c).trim()).filter(Boolean);
  Object.keys(produto.estoque || {}).forEach((chave) => {
    const { cor } = partesDaVariacao(chave);
    if (cor.trim() && !cores.some((c) => normalizar(c) === normalizar(cor))) cores.push(cor.trim());
  });
  return cores.length ? cores : [SEM_COR];
}

function montarCartao(id, produto, cor, variasCores, porTamanho) {
  const tamanhos = ordenarTamanhos(Object.keys(porTamanho));
  return {
    id: cor ? id + '__' + cor : id,
    produtoId: id,
    nome: variasCores && cor ? produto.nome + ' — ' + cor : produto.nome,
    nomeBase: produto.nome,
    corNome: cor,
    categoria: produto.categoria,
    preco: Number(produto.preco) || 0,
    precoAntigo: Number(produto.precoAntigo) || 0,
    tamanhos,
    variacaoPorTamanho: Object.fromEntries(tamanhos.map((t) => [t, porTamanho[t].variacao])),
    maximoPorTamanho: Object.fromEntries(tamanhos.map((t) => [t, porTamanho[t].maximo])),
    cor: corDoCartao(cor),
    destaque: Boolean(produto.destaque),
    novo: Boolean(produto.novo),
    imagem: produto.imagem || '',
    esgotado: tamanhos.length === 0,
  };
}

/**
 * Um cartão por cor, com os tamanhos que têm estoque. Cor sem nenhuma peça some;
 * se o produto inteiro esgotou, aparece uma vez só marcado como esgotado.
 */
function cartoesDoProduto(id, produto) {
  const cores = coresDoProduto(produto);
  const cartoes = cores.map((cor) => montarCartao(id, produto, cor, cores.length > 1, tamanhosDaCor(produto, cor)));
  const comEstoque = cartoes.filter((c) => !c.esgotado);
  if (comEstoque.length) return comEstoque;
  return [{ ...cartoes[0], id, nome: produto.nome, corNome: '' }];
}

async function listarVitrine() {
  const instantaneo = await banco.collection('vitrine').doc(LOJA_ID).collection('produtos').get();
  const cartoes = instantaneo.docs.flatMap((d) => cartoesDoProduto(d.id, d.data()));
  return cartoes.sort((a, b) => Number(b.destaque) - Number(a.destaque) || Number(b.novo) - Number(a.novo));
}

/** Ajustes do dono (WhatsApp, Pix, parcelas, aviso, benefícios): vitrine/linove/config/site.
    Os textos do início ficam em config/textos e vão junto, na chave "textos". */
async function lerDocumentoConfig(nome) {
  try {
    const doc = await banco.collection('vitrine').doc(LOJA_ID).collection('config').doc(nome).get();
    return doc.exists ? doc.data() : {};
  } catch (erro) {
    return {};
  }
}

async function lerConfigSite() {
  const [site, textos] = await Promise.all([lerDocumentoConfig('site'), lerDocumentoConfig('textos')]);
  return { ...site, textos };
}

/* ---------- Pedido ---------- */
function itemDoPedido(item) {
  return {
    produtoId: item.produtoId || null,
    variacao: item.variacao || item.tamanho,
    nome: item.nome,
    tamanho: item.tamanho,
    cor: item.corNome || '',
    quantidade: item.qtd,
    precoUnitario: item.preco,
  };
}

/** Frete escolhido pelo cliente no carrinho (opcional). */
function freteDoPedido(frete) {
  if (!frete || !Number.isFinite(Number(frete.valor))) return null;
  return {
    servico: String(frete.servico || '').slice(0, 60),
    valor: Math.round(Math.max(Number(frete.valor), 0) * 100) / 100,
    prazo: Math.max(parseInt(frete.prazo, 10) || 0, 0),
    cep: String(frete.cep || '').replace(/\D/g, '').slice(0, 8),
  };
}

function enviarPedido({ codigo, itens, cliente, regiao, frete }) {
  const lista = itens.slice(0, MAXIMO_ITENS).map(itemDoPedido);
  const pedido = {
    codigo,
    itens: lista,
    total: Math.round(lista.reduce((soma, i) => soma + i.precoUnitario * i.quantidade, 0) * 100) / 100,
    cliente: String(cliente || '').slice(0, 80),
    regiao: String(regiao || '').slice(0, 40),
    status: 'novo',
    origem: 'site',
    criadoEm: firebase.firestore.FieldValue.serverTimestamp(),
  };
  const entrega = freteDoPedido(frete);
  if (entrega) pedido.frete = entrega;
  return banco.collection('lojas').doc(LOJA_ID).collection('pedidosSite').add(pedido);
}

window.Loja.registrarVitrine({ listarVitrine, lerConfigSite, enviarPedido });
})();
