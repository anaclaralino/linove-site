/* Dados compartilhados entre loja e admin.
   Os produtos vêm do sistema de vendas (vitrine no Firebase, via vitrine.js).
   Se a vitrine não responder ou estiver vazia, usa os produtos locais abaixo. */
(function () {
  'use strict';

  const CHAVE_PRODUTOS = 'linove_produtos_v2';
  const CHAVE_CONFIG = 'linove_config';
  const CONFIG_PADRAO = {
    whatsappNorteNordeste: '5585999802312',
    whatsappDemais: '5511961569828',
    nomeLoja: 'LINOVÉ',
    descontoPix: 5,
    parcelas: 3,
     freteApi: '/api/frete',          // URL da função api/frete (ex.: https://seusite.vercel.app/api/frete)
    freteGratisAcima: 299,
    aviso: { ativo: false, texto: '' },
    beneficios: null
  };
  let configRemota = {};

  const CATEGORIAS = ['Camisetas'];
  const TAMANHOS = ['P', 'M', 'G', 'GG'];

  const PRODUTOS_INICIAIS = [];

  function lerJson(chave, valorPadrao) {
    try {
      const bruto = localStorage.getItem(chave);
      return bruto ? JSON.parse(bruto) : valorPadrao;
    } catch (erro) {
      return valorPadrao;
    }
  }

  function gravarJson(chave, valor) {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
    } catch (erro) {
      /* armazenamento indisponível: segue sem persistir */
    }
  }

  function listarProdutos() {
    const salvos = lerJson(CHAVE_PRODUTOS, null);
    if (salvos) return salvos;
    gravarJson(CHAVE_PRODUTOS, PRODUTOS_INICIAIS);
    return PRODUTOS_INICIAIS.slice();
  }

  function salvarProdutos(lista) {
    gravarJson(CHAVE_PRODUTOS, lista);
  }

  function lerConfig() {
    return Object.assign({}, CONFIG_PADRAO, lerJson(CHAVE_CONFIG, {}), configRemota);
  }

  /** Configurações feitas pelo dono em admin.html (valem para todos os visitantes). */
  function definirConfigRemota(config) {
    configRemota = config && typeof config === 'object' ? config : {};
  }

  function salvarConfig(config) {
    gravarJson(CHAVE_CONFIG, config);
  }

  function formatarPreco(valor) {
    return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function escaparHtml(texto) {
    const mapa = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(texto).replace(/[&<>"']/g, (c) => mapa[c]);
  }

  /* Imagem placeholder (SVG) até o cliente enviar fotos reais */
  function imagemProduto(produto) {
    if (produto.imagem) return produto.imagem;
    const traco = produto.cor === '#e8e8ea' ? '#111' : '#fff';
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c1c21"/><stop offset="1" stop-color="#0a0a0c"/></linearGradient></defs>' +
      '<rect width="400" height="500" fill="url(#g)"/>' +
      '<path d="M130 120l-70 50 30 50 40-25v185h140V195l40 25 30-50-70-50c-10 25-35 38-70 38s-60-13-70-38z" fill="' + produto.cor + '" stroke="' + traco + '" stroke-opacity=".25" stroke-width="2"/>' +
      '</svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  /* ---------- Ponte com o sistema (preenchida por vitrine.js) ---------- */
  const ESPERA_VITRINE_MS = 6000;
  let registrar;
  const vitrinePronta = new Promise((resolver) => { registrar = resolver; });

  function registrarVitrine(api) {
    registrar(api);
  }

  function esperarVitrine() {
    const limite = new Promise((resolver) => setTimeout(() => resolver(null), ESPERA_VITRINE_MS));
    return Promise.race([vitrinePronta, limite]);
  }

  async function carregarConfigRemota(api) {
    try { if (api && api.lerConfigSite) definirConfigRemota(await api.lerConfigSite()); } catch (erro) { /* usa as configurações padrão */ }
  }

  /** Só produtos publicados pelo sistema de vendas. */
  async function carregarProdutos() {
    try {
      const api = await esperarVitrine();
      await carregarConfigRemota(api);
      return api ? await api.listarVitrine() : [];
    } catch (erro) {
      return [];
    }
  }

  async function enviarPedido(pedido) {
    const api = await esperarVitrine();
    if (!api) throw new Error('Sistema indisponível');
    return api.enviarPedido(pedido);
  }

  function gerarCodigoPedido() {
    return Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  window.Loja = {
    CATEGORIAS, TAMANHOS,
    listarProdutos, salvarProdutos, lerConfig, salvarConfig, definirConfigRemota,
    formatarPreco, escaparHtml, imagemProduto,
    registrarVitrine, carregarProdutos, enviarPedido, gerarCodigoPedido
  };
})();
