/* LINOVÉ — loja. Ordem: Constantes → Utilitários → Componentes → Init */
(function () {
  'use strict';

  const { carregarProdutos, enviarPedido, gerarCodigoPedido, lerConfig, formatarPreco, escaparHtml, imagemProduto, TAMANHOS } = window.Loja;

  const CHAVE_CARRINHO = 'linove_carrinho';
  const CHAVE_FAVORITOS = 'linove_favoritos';
  const CHAVE_COOKIES = 'linove_cookies';
  const CHAVE_REGIAO = 'linove_regiao';
  const CHAVE_NOME = 'linove_nome';
  const CHAVE_CEP = 'linove_cep';
  const ORDEM_TAMANHOS = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'G1', 'G2', 'G3', 'UN'];
  const NOME_REGIAO = { ne: 'Norte/Nordeste', sul: 'Sul/Sudeste/CO' };
  const REGIOES = { ne: 'whatsappNorteNordeste', sul: 'whatsappDemais' };
  const LIMIAR_VISIBILIDADE = 0.15;
  const SCROLL_NAVBAR_PX = 40;
  const DURACAO_TOAST_MS = 2200;
  const ICONE_CORACAO = '<svg viewBox="0 0 24 24"><path d="M12 21s-8-5.200-8-11a4.600 4.600 0 0 1 8-3 4.600 4.600 0 0 1 8 3c0 5.800-8 11-8 11z"/></svg>';

  const estado = { carregando: true, produtos: [], carrinho: [], favoritos: [], regiao: '', tamanho: '', busca: '', tamanhosEscolhidos: {}, corAtiva: {}, numeros: {}, frete: null,
    catalogo: { categorias: new Set(), cores: new Set(), tamanhos: new Set(), min: null, max: null, ordem: 'vendidos' } };
  const $ = (id) => document.getElementById(id);

  /* ---------- Utilitários ---------- */
  function lerLista(chave) {
    try { return JSON.parse(localStorage.getItem(chave)) || []; } catch (e) { return []; }
  }
  function gravarLista(chave, lista) {
    try { localStorage.setItem(chave, JSON.stringify(lista)); } catch (e) { /* sem persistência */ }
  }
  function mostrarToast(mensagem) {
    const toast = $('toast');
    toast.textContent = mensagem;
    toast.classList.add('visivel');
    setTimeout(() => toast.classList.remove('visivel'), DURACAO_TOAST_MS);
  }
  function linkWhatsapp(mensagem, regiao) {
    const numero = lerConfig()[REGIOES[regiao] || REGIOES.ne];
    return 'https://wa.me/' + numero + '?text=' + encodeURIComponent(mensagem);
  }
  function definirRegiao(regiao) {
    estado.regiao = regiao;
    try { localStorage.setItem(CHAVE_REGIAO, regiao); } catch (e) { /* ignora */ }
    $('regiao-carrinho').value = regiao;
  }
  function achar(id) { return estado.produtos.find((p) => p.id === id); }
  function filtrarPorTamanho(lista) {
    return estado.tamanho ? lista.filter((p) => p.tamanhos.includes(estado.tamanho)) : lista;
  }

  /* ---------- Cartão de produto ---------- */
  function htmlTamanhos(produto) {
    const escolhido = estado.tamanhosEscolhidos[produto.id] || '';
    return produto.tamanhos.map((t) =>
      '<button class="tamanho" data-tamanho="' + t + '" aria-pressed="' + (escolhido === t) + '">' + t + '</button>').join('');
  }
  function htmlCondicoes(produto) {
    const config = lerConfig();
    const parcelas = Math.max(Number(config.parcelas) || 1, 1);
    const pix = formatarPreco(produto.preco * (1 - (Number(config.descontoPix) || 0) / 100));
    return '<p class="produto__condicoes">' + parcelas + 'x de ' + formatarPreco(produto.preco / parcelas) + ' ou <strong>' + pix + '</strong> no Pix</p>';
  }
  function htmlEtiquetas(produto) {
    const oferta = produto.precoAntigo > produto.preco;
    const pct = oferta ? Math.round((1 - produto.preco / produto.precoAntigo) * 100) : 0;
    return (produto.novo ? '<span class="etiqueta">Lançamento</span>' : '') +
      (oferta ? '<span class="etiqueta etiqueta--oferta">-' + pct + '%</span>' : '');
  }
  function htmlPrecos(produto) {
    const antigo = produto.precoAntigo > produto.preco ? '<span class="produto__preco-antigo">' + formatarPreco(produto.precoAntigo) + '</span>' : '';
    return '<div class="produto__precos"><span class="produto__preco">' + formatarPreco(produto.preco) + '</span>' + antigo + '</div>';
  }
  function chaveProduto(produto) { return produto.produtoId || produto.id; }
  function agruparPorProduto(lista) {
    const grupos = new Map();
    lista.forEach((p) => {
      const chave = chaveProduto(p);
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(p);
    });
    return [...grupos.values()];
  }
  function cartaoAtivo(grupo) {
    return grupo.find((p) => p.id === estado.corAtiva[chaveProduto(p)]) || grupo[0];
  }
  function htmlBolinhasCor(produto, grupo) {
    if (grupo.length < 2) return '';
    return '<div class="produto__cores" role="group" aria-label="Cores">' + grupo.map((p) =>
      '<button type="button" class="cor-bolinha" data-cor-id="' + escaparHtml(p.id) + '" style="--c:' + corSegura(p.cor) + '" aria-pressed="' + (p.id === produto.id) +
      '" aria-label="' + escaparHtml(p.corNome) + '" title="' + escaparHtml(p.corNome) + '"></button>').join('') +
      '<span class="produto__cor-nome">' + escaparHtml(produto.corNome) + '</span></div>';
  }
  function cartaoProduto(produto, grupo, jaVisivel) {
    grupo = grupo || [produto];
    const favorito = estado.favoritos.includes(produto.id);
    const numero = dois(estado.numeros[chaveProduto(produto)] || estado.produtos.indexOf(produto) + 1);
    return '<article class="produto fade-in' + (jaVisivel ? ' visivel' : '') + '" data-id="' + produto.id + '" data-grupo="' + escaparHtml(chaveProduto(produto)) + '" data-ids="' + grupo.map((p) => escaparHtml(p.id)).join(',') + '">' +
      '<span class="produto__num">Nº ' + numero + '</span>' +
      '<div class="produto__etiquetas">' + htmlEtiquetas(produto) + '</div>' +
      '<div class="produto__acoes"><button class="acao-imagem" data-favoritar aria-pressed="' + favorito + '" aria-label="Favoritar">' + ICONE_CORACAO + '</button></div>' +
      '<div class="produto__imagem" data-rapida><img src="' + imagemProduto(produto) + '" alt="' + escaparHtml(produto.nomeBase || produto.nome) + '" loading="lazy" width="400" height="500"><span class="produto__rapida">Visualização rápida</span></div>' +
      '<div class="produto__info"><h3 class="produto__nome">' + escaparHtml(produto.nomeBase || produto.nome) + '</h3>' + htmlBolinhasCor(produto, grupo) +
      htmlPrecos(produto) + htmlCondicoes(produto) +
      '<div class="produto__tamanhos" role="group" aria-label="Tamanhos">' + htmlTamanhos(produto) + '</div>' +
      (produto.esgotado
        ? '<button class="botao botao--primario botao--bloco" disabled>Esgotado</button>'
        : '<button class="botao botao--primario botao--bloco" data-adicionar>Adicionar ao carrinho</button>') + '</div></article>';
  }
  /** Troca a cor mostrada no cartão (e nos outros cartões do mesmo produto na página). */
  function trocarCor(idCor) {
    const escolhido = achar(idCor);
    if (!escolhido) return;
    estado.corAtiva[chaveProduto(escolhido)] = idCor;
    document.querySelectorAll('.produto[data-grupo="' + chaveProduto(escolhido) + '"]').forEach((el) => {
      const grupo = (el.dataset.ids || '').split(',').map(achar).filter(Boolean);
      if (!grupo.some((p) => p.id === idCor)) return;
      const modelo = document.createElement('template');
      modelo.innerHTML = cartaoProduto(escolhido, grupo, true);
      el.replaceWith(modelo.content.firstElementChild);
    });
  }

  /* ---------- Renderização das seções ---------- */
  function preencher(idGrade, lista, mensagemVazia) {
    const vazio = estado.carregando ? 'Carregando peças…' : mensagemVazia;
    const cartoes = agruparPorProduto(lista).map((grupo) => cartaoProduto(cartaoAtivo(grupo), grupo)).join('');
    $(idGrade).innerHTML = lista.length ? cartoes : (vazio ? '<p class="vazio">' + vazio + '</p>' : '');
  }
  /** Vitrine editorial: até 2 peças em painéis grandes + painel da marca. */
  function renderizarDestaques(lista) {
    const grupos = agruparPorProduto(lista).slice(0, 2);
    if (!grupos.length) {
      $('grade-vendidos').innerHTML = estado.carregando ? '<p class="vazio">Carregando peças…</p>' : '<p class="vazio">Em breve.</p>';
      return;
    }
    const paineis = grupos.map((grupo, i) => {
      const p = cartaoAtivo(grupo);
      return '<button type="button" class="painel-destaque fade-in" data-abrir="' + escaparHtml(p.id) + '">' +
        '<img src="' + imagemProduto(p) + '" alt="' + escaparHtml(p.nomeBase || p.nome) + '" loading="lazy" width="400" height="500">' +
        '<span class="painel-destaque__vertical">Nº ' + dois(i + 1) + ' · ' + escaparHtml(p.categoria || 'Linové') + '</span>' +
        '<span class="painel-destaque__rodape"><small>Peça em destaque</small><strong>' + escaparHtml(p.nomeBase || p.nome) + '</strong><em>' + formatarPreco(p.preco) + ' · Ver peça →</em></span></button>';
    }).join('');
    $('grade-vendidos').innerHTML = paineis +
      '<a class="painel-destaque painel-destaque--marca fade-in" href="#todos"><img class="painel-destaque__logo" src="assets/images/logo-linove.png" alt="" aria-hidden="true" width="1401" height="1009"><span class="painel-destaque__adesivos"><b style="--giro:-5deg">Oversized</b><b style="--giro:4deg">Y2K ✦ Dark</b><b style="--giro:-3deg">Unissex</b></span><span class="painel-destaque__marca-titulo">Vista sua<br><em>identidade.</em></span><span class="painel-destaque__marca-texto">Oversized, Y2K e dark. Peças feitas pra quem não passa batido.</span><span class="botao botao--primario">Ver todas as peças</span></a>';
  }
  function renderizarSecoes() {
    const todos = estado.produtos;
    preencher('grade-lancamentos', filtrarPorTamanho(todos.filter((p) => p.novo)), 'Nenhuma peça neste tamanho.');
    renderizarCatalogo();
    renderizarDestaques(todos.filter((p) => p.destaque));
    const ofertas = todos.filter((p) => p.precoAntigo > p.preco);
    $('ofertas').hidden = !ofertas.length;
    $('link-ofertas').hidden = !ofertas.length;
    preencher('grade-ofertas', ofertas, '');
    renderizarResultados();
    observarFadeIn();
  }
  /** Só os tamanhos que existem nos produtos à venda. */
  function tamanhosDisponiveis() {
    const todos = new Set(estado.produtos.flatMap((p) => p.tamanhos));
    const posicao = (t) => (ORDEM_TAMANHOS.indexOf(t) < 0 ? ORDEM_TAMANHOS.length : ORDEM_TAMANHOS.indexOf(t));
    const lista = [...todos].sort((a, b) => posicao(a) - posicao(b));
    return lista.length ? lista : TAMANHOS;
  }
  function renderizarFiltros() {
    $('filtros-tamanho').innerHTML = tamanhosDisponiveis().map((t) =>
      '<button class="filtro" data-filtro-tamanho="' + t + '" aria-pressed="' + (estado.tamanho === t) + '">Tam. ' + t + '</button>').join('');
  }
  function renderizarResultados() {
    const termo = estado.busca.trim().toLowerCase();
    const mostrando = termo === ':favoritos' || termo.length > 0;
    $('resultados').hidden = !mostrando;
    if (!mostrando) return;
    const lista = termo === ':favoritos'
      ? estado.produtos.filter((p) => estado.favoritos.includes(p.id))
      : estado.produtos.filter((p) => p.nome.toLowerCase().includes(termo));
    $('titulo-resultados').textContent = termo === ':favoritos' ? 'Meus favoritos' : 'Resultados para "' + estado.busca.trim() + '"';
    preencher('grade-resultados', lista, 'Nada encontrado.');
  }

  /* ---------- Catálogo: aba "Todos os produtos" ---------- */
  let noCatalogo = false;

  const dois = (n) => String(n).padStart(2, '0');
  function corSegura(cor) { return /^#[0-9a-f]{3,8}$/i.test(cor || '') ? cor : '#777'; }
  function contarPor(lista, extrair) {
    const mapa = new Map();
    lista.forEach((p) => [].concat(extrair(p)).filter(Boolean).forEach((v) => {
      const atual = mapa.get(v) || { qtd: 0, cor: p.cor };
      mapa.set(v, { qtd: atual.qtd + 1, cor: atual.cor });
    }));
    return mapa;
  }
  function ordenarMapaTamanhos(mapa) {
    const pos = (t) => (ORDEM_TAMANHOS.indexOf(t) < 0 ? ORDEM_TAMANHOS.length : ORDEM_TAMANHOS.indexOf(t));
    return new Map([...mapa].sort((a, b) => pos(a[0]) - pos(b[0])));
  }
  function htmlOpcaoFiltro(grupo, valor, info) {
    const bolinha = grupo === 'cores' ? '<i class="catalogo__cor" style="background:' + corSegura(info.cor) + '"></i>' : '';
    return '<label class="catalogo__opcao"><input type="checkbox" data-grupo="' + grupo + '" value="' + escaparHtml(valor) + '"' +
      (estado.catalogo[grupo].has(valor) ? ' checked' : '') + '><span>' + escaparHtml(valor) + '</span><small>' + info.qtd + '</small>' + bolinha + '</label>';
  }
  function htmlGrupoFiltro(titulo, grupo, mapa) {
    if (!mapa.size) return '';
    return '<div class="catalogo__grupo"><h3 class="catalogo__rotulo">' + titulo + '</h3>' +
      [...mapa].map(([valor, info]) => htmlOpcaoFiltro(grupo, valor, info)).join('') + '</div>';
  }
  function htmlCampoPreco(rotulo, chave, placeholder) {
    const valor = estado.catalogo[chave];
    return '<label>' + rotulo + '<input class="campo__entrada" inputmode="decimal" maxlength="8" data-preco="' + chave +
      '" placeholder="' + placeholder + '" value="' + (valor === null ? '' : valor) + '"></label>';
  }
  function renderizarPainelFiltros() {
    const todos = estado.produtos;
    const categorias = contarPor(todos, (p) => p.categoria);
    const precos = todos.map((p) => p.preco);
    $('painel-filtros').innerHTML =
      (categorias.size > 1 ? htmlGrupoFiltro('Categoria', 'categorias', categorias) : '') +
      htmlGrupoFiltro('Cor', 'cores', contarPor(todos, (p) => p.corNome)) +
      htmlGrupoFiltro('Tamanho', 'tamanhos', ordenarMapaTamanhos(contarPor(todos, (p) => p.tamanhos))) +
      '<div class="catalogo__grupo"><h3 class="catalogo__rotulo">Preço</h3><div class="catalogo__preco">' +
      htmlCampoPreco('De', 'min', precos.length ? Math.floor(Math.min(...precos)) : '0') +
      htmlCampoPreco('Até', 'max', precos.length ? Math.ceil(Math.max(...precos)) : '0') + '</div></div>';
  }
  function filtrarCatalogo() {
    const f = estado.catalogo;
    return estado.produtos.filter((p) =>
      (!f.categorias.size || f.categorias.has(p.categoria)) &&
      (!f.cores.size || f.cores.has(p.corNome)) &&
      (!f.tamanhos.size || p.tamanhos.some((t) => f.tamanhos.has(t))) &&
      (f.min === null || p.preco >= f.min) && (f.max === null || p.preco <= f.max));
  }
  function ordenarCatalogo(lista) {
    const comparar = {
      lancamentos: (a, b) => Number(b.novo) - Number(a.novo),
      menor: (a, b) => a.preco - b.preco,
      maior: (a, b) => b.preco - a.preco,
      nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR')
    }[estado.catalogo.ordem];
    return comparar ? lista.slice().sort(comparar) : lista;
  }
  function renderizarCatalogo() {
    const lista = ordenarCatalogo(filtrarCatalogo());
    $('contagem-catalogo').textContent = estado.carregando ? '' : lista.length + (lista.length === 1 ? ' peça' : ' peças');
    preencher('grade-todos', lista, estado.produtos.length ? 'Nenhuma peça com esses filtros.' : 'Em breve.');
    observarFadeIn();
  }
  function aoMarcarFiltro(e) {
    const caixa = e.target;
    if (!caixa.dataset.grupo) return;
    const conjunto = estado.catalogo[caixa.dataset.grupo];
    if (caixa.checked) conjunto.add(caixa.value); else conjunto.delete(caixa.value);
    renderizarCatalogo();
  }
  function aoDigitarPreco(e) {
    if (!e.target.dataset.preco) return;
    const numero = parseFloat(e.target.value.replace(',', '.'));
    estado.catalogo[e.target.dataset.preco] = Number.isFinite(numero) ? numero : null;
    renderizarCatalogo();
  }
  function limparFiltros() {
    Object.assign(estado.catalogo, { categorias: new Set(), cores: new Set(), tamanhos: new Set(), min: null, max: null });
    renderizarPainelFiltros();
    renderizarCatalogo();
  }
  function aplicarVista() {
    const catalogo = location.hash === '#todos';
    document.body.classList.toggle('ver-catalogo', catalogo);
    if (catalogo) window.scrollTo(0, 0);
    else if (noCatalogo) { const alvo = $(location.hash.slice(1)); if (alvo) alvo.scrollIntoView(); }
    noCatalogo = catalogo;
  }
  function abrirCatalogo(categoria) {
    estado.catalogo.categorias = categoria ? new Set([categoria]) : new Set();
    renderizarPainelFiltros();
    renderizarCatalogo();
    if (location.hash === '#todos') aplicarVista(); else location.hash = '#todos';
  }
  function iniciarCatalogo() {
    const barra = $('filtros-catalogo');
    barra.addEventListener('change', aoMarcarFiltro);
    barra.addEventListener('input', aoDigitarPreco);
    barra.addEventListener('click', (e) => { if (e.target.hasAttribute('data-limpar-filtros')) limparFiltros(); });
    $('ordem-catalogo').addEventListener('change', (e) => { estado.catalogo.ordem = e.target.value; renderizarCatalogo(); });
    if (window.matchMedia('(max-width: 900px)').matches) barra.open = false;
    window.addEventListener('hashchange', aplicarVista);
  }

  /* ---------- Menu "Produtos" ---------- */
  const GIROS_ADESIVO = [-6, 5, -3, 7, -5, 3];
  function htmlLinhaMenu(categoria, lista, indice) {
    const pecas = new Set(lista.filter((p) => p.categoria === categoria).map((p) => p.produtoId || p.id)).size;
    return '<a class="menu-produtos__adesivo" style="--giro:' + GIROS_ADESIVO[indice % GIROS_ADESIVO.length] + 'deg" href="#todos" data-categoria="' + escaparHtml(categoria) + '">' +
      '<strong>' + escaparHtml(categoria) + '</strong><small>' + pecas + (pecas === 1 ? ' peça' : ' peças') + '</small></a>';
  }
  function renderizarMenuProdutos() {
    const lista = estado.produtos;
    const categorias = [...new Set(lista.map((p) => p.categoria).filter(Boolean))];
    $('conteudo-produtos').innerHTML = categorias.map((c, i) => htmlLinhaMenu(c, lista, i)).join('') +
      '<a class="menu-produtos__adesivo menu-produtos__adesivo--todos" style="--giro:-2deg" href="#todos" data-categoria="">✦ Ver tudo →</a>';
  }
  function renderizarCategorias() {
    const lista = estado.produtos;
    const categorias = [...new Set(lista.map((p) => p.categoria).filter(Boolean))].slice(0, 6);
    $('categorias').hidden = categorias.length < 2;
    $('grade-categorias').innerHTML = categorias.map((categoria, i) => {
      const itens = lista.filter((p) => p.categoria === categoria);
      const pecas = new Set(itens.map(chaveProduto)).size;
      return '<a class="categoria-cartao fade-in" href="#todos" data-categoria="' + escaparHtml(categoria) + '">' +
        '<img src="' + imagemProduto(itens[0]) + '" alt="" loading="lazy" width="400" height="500">' +
        '<span class="categoria-cartao__num">Nº ' + dois(i + 1) + '</span>' +
        '<span class="categoria-cartao__texto"><strong>' + escaparHtml(categoria) + '</strong><small>' + pecas + (pecas === 1 ? ' peça' : ' peças') + ' →</small></span></a>';
    }).join('');
  }
  function alternarMenuProdutos(abrir) {
    $('painel-produtos').hidden = !abrir;
    $('botao-produtos').setAttribute('aria-expanded', String(abrir));
  }
  function iniciarMenuProdutos() {
    const menu = $('menu-produtos');
    const comMouse = () => window.matchMedia('(min-width: 901px) and (hover: hover)').matches;
    let atraso;
    $('botao-produtos').addEventListener('click', () => alternarMenuProdutos(comMouse() || $('painel-produtos').hidden));
    menu.addEventListener('mouseenter', () => { if (comMouse()) { clearTimeout(atraso); alternarMenuProdutos(true); } });
    menu.addEventListener('mouseleave', () => { if (comMouse()) atraso = setTimeout(() => alternarMenuProdutos(false), 200); });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) alternarMenuProdutos(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') alternarMenuProdutos(false); });
    $('grade-vendidos').addEventListener('click', (e) => {
      const painel = e.target.closest('[data-abrir]');
      if (painel) abrirModal(painel.dataset.abrir);
    });
    $('grade-categorias').addEventListener('click', (e) => {
      const link = e.target.closest('[data-categoria]');
      if (!link) return;
      e.preventDefault();
      abrirCatalogo(link.dataset.categoria);
    });
    $('conteudo-produtos').addEventListener('click', (e) => {
      const link = e.target.closest('[data-categoria]');
      if (!link) return;
      e.preventDefault();
      alternarMenuProdutos(false);
      abrirCatalogo(link.dataset.categoria);
    });
  }

  /* ---------- Favoritos ---------- */
  function atualizarFavoritosUi() {
    $('contador-favoritos').textContent = estado.favoritos.length;
    document.querySelectorAll('[data-favoritar]').forEach((b) => {
      b.setAttribute('aria-pressed', String(estado.favoritos.includes(b.closest('.produto').dataset.id)));
    });
    const itens = estado.favoritos.map(achar).filter(Boolean);
    $('lista-favoritos').innerHTML = itens.length ? itens.map((p) =>
      '<div class="item-carrinho" data-id="' + p.id + '"><img src="' + imagemProduto(p) + '" alt="">' +
      '<div><p class="item-carrinho__nome">' + escaparHtml(p.nome) + '</p><button class="item-carrinho__remover" data-rapida-fav>Ver peça</button></div>' +
      '<button class="item-carrinho__remover" data-desfavoritar="' + p.id + '">Remover</button></div>').join('')
      : '<p class="gaveta__vazia">Nenhum favorito ainda.</p>';
  }
  function alternarFavorito(id) {
    const i = estado.favoritos.indexOf(id);
    if (i >= 0) estado.favoritos.splice(i, 1); else estado.favoritos.push(id);
    gravarLista(CHAVE_FAVORITOS, estado.favoritos);
    atualizarFavoritosUi();
  }

  /* ---------- Carrinho ---------- */
  function totalCarrinho() {
    return estado.carrinho.reduce((soma, item) => soma + item.preco * item.qtd, 0);
  }
  /* ---------- Frete ---------- */
  function precoFrete(opcao) {
    const gratisAcima = Number(lerConfig().freteGratisAcima) || 0;
    const menor = Math.min(...estado.frete.opcoes.map((o) => o.preco));
    return gratisAcima && totalCarrinho() >= gratisAcima && opcao.preco === menor ? 0 : opcao.preco;
  }
  function opcaoEscolhida() {
    const f = estado.frete;
    return f && f.opcoes.length ? f.opcoes[Math.min(f.escolhida, f.opcoes.length - 1)] : null;
  }
  function valorFrete() {
    const opcao = opcaoEscolhida();
    return opcao ? precoFrete(opcao) : 0;
  }
  function assinaturaCarrinho() {
    return estado.carrinho.map((i) => i.id + ':' + i.tamanho + ':' + i.qtd).join('|');
  }
  function formatarCep(valor) {
    const d = String(valor).replace(/\D/g, '').slice(0, 8);
    return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
  }
  async function buscarLocalCep(cep) {
    try {
      const r = await fetch('https://viacep.com.br/ws/' + cep + '/json/');
      const d = await r.json();
      return d && !d.erro ? (d.localidade + '/' + d.uf) : '';
    } catch (e) { return ''; }
  }
  async function consultarFrete(cep) {
    const api = lerConfig().freteApi;
    if (!api) return [];
    const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cep: cep, itens: estado.carrinho.map((i) => ({ qtd: i.qtd, preco: i.preco })) }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.erro || 'falha');
    return d.opcoes || [];
  }
  async function calcularFrete() {
    const cep = $('cep-carrinho').value.replace(/\D/g, '');
    const saida = $('frete-resultado');
    if (cep.length !== 8) { estado.frete = null; renderizarTotais(); saida.textContent = 'Digite um CEP com 8 números.'; return; }
    if (!estado.carrinho.length) { estado.frete = null; renderizarTotais(); saida.textContent = 'Adicione uma peça ao carrinho primeiro.'; return; }
    saida.textContent = 'Calculando…';
    try { localStorage.setItem(CHAVE_CEP, cep); } catch (e) { /* ignora */ }
    const assinatura = assinaturaCarrinho();
    const [local, opcoes] = await Promise.all([buscarLocalCep(cep), consultarFrete(cep).catch(() => null)]);
    estado.frete = { cep: cep, local: local, opcoes: opcoes || [], escolhida: 0, assinatura: assinatura, falhou: opcoes === null };
    renderizarFrete();
  }
  function renderizarFrete() {
    const f = estado.frete;
    const saida = $('frete-resultado');
    if (!f) { saida.innerHTML = ''; }
    else if (!f.opcoes.length) {
      saida.innerHTML = '<p class="frete__aviso">' + (f.local ? escaparHtml(f.local) + ' · ' : '') +
        (f.falhou ? 'Não consegui calcular agora.' : 'O frete será combinado no atendimento.') + ' O valor sai no WhatsApp.</p>';
    } else {
      saida.innerHTML = (f.local ? '<p class="frete__aviso">' + escaparHtml(f.local) + '</p>' : '') + f.opcoes.map((o, i) =>
        '<label class="frete__opcao"><input type="radio" name="frete-opcao" value="' + i + '"' + (i === f.escolhida ? ' checked' : '') + '>' +
        '<span>' + escaparHtml(o.nome) + (o.prazo ? ' <small>' + o.prazo + (o.prazo === 1 ? ' dia útil' : ' dias úteis') + '</small>' : '') + '</span>' +
        '<strong>' + (precoFrete(o) === 0 ? 'Grátis' : formatarPreco(precoFrete(o))) + '</strong></label>').join('');
    }
    renderizarTotais();
  }
  function renderizarTotais() {
    const opcao = opcaoEscolhida();
    $('subtotal-carrinho').textContent = formatarPreco(totalCarrinho());
    $('valor-frete').textContent = opcao ? (valorFrete() === 0 ? 'Grátis' : formatarPreco(valorFrete())) : '—';
    $('total-carrinho').textContent = formatarPreco(totalCarrinho() + valorFrete());
  }
  function renderizarCarrinho() {
    const quantidade = estado.carrinho.reduce((s, i) => s + i.qtd, 0);
    $('contador-carrinho').textContent = quantidade;
    renderizarTotais();
    $('finalizar-whatsapp').setAttribute('aria-disabled', String(quantidade === 0));
    $('lista-carrinho').innerHTML = estado.carrinho.length ? estado.carrinho.map((item, i) =>
      '<div class="item-carrinho"><img src="' + imagemProduto(item) + '" alt="">' +
      '<div><p class="item-carrinho__nome">' + escaparHtml(item.nome) + '</p>' +
      '<p class="item-carrinho__meta">Tamanho ' + escaparHtml(item.tamanho) + '</p>' +
      '<div class="item-carrinho__controles"><button class="qtd-botao" data-menos="' + i + '" aria-label="Diminuir">−</button>' +
      '<span>' + item.qtd + '</span><button class="qtd-botao" data-mais="' + i + '" aria-label="Aumentar">+</button>' +
      '<button class="item-carrinho__remover" data-remover="' + i + '">Remover</button></div></div>' +
      '<span class="item-carrinho__preco">' + formatarPreco(item.preco * item.qtd) + '</span></div>').join('')
      : '<p class="gaveta__vazia">Seu carrinho está vazio.</p>';
    if (estado.frete && estado.frete.assinatura !== assinaturaCarrinho()) {
      if (estado.carrinho.length) { $('cep-carrinho').value = formatarCep(estado.frete.cep); calcularFrete(); } else { estado.frete = null; renderizarFrete(); }
    }
  }
  function adicionarAoCarrinho(id) {
    const produto = achar(id);
    if (!produto || produto.esgotado) return false;
    const tamanho = estado.tamanhosEscolhidos[id] || (produto.tamanhos.length === 1 ? produto.tamanhos[0] : '');
    if (!tamanho) { mostrarToast('Escolha um tamanho primeiro'); return false; }
    const existente = estado.carrinho.find((i) => i.id === id && i.tamanho === tamanho);
    const maximo = (produto.maximoPorTamanho && produto.maximoPorTamanho[tamanho]) || Infinity;
    if (existente && existente.qtd >= maximo) { mostrarToast('Só temos ' + maximo + ' nesse tamanho'); return false; }
    if (existente) existente.qtd += 1;
    else estado.carrinho.push(itemDoCarrinho(produto, tamanho, maximo));
    gravarLista(CHAVE_CARRINHO, estado.carrinho);
    renderizarCarrinho();
    mostrarToast('Adicionado ao carrinho');
    return true;
  }
  function itemDoCarrinho(produto, tamanho, maximo) {
    return {
      id: produto.id, produtoId: produto.produtoId || null, nome: produto.nome, preco: produto.preco, cor: produto.cor,
      corNome: produto.corNome || '', imagem: produto.imagem, tamanho: tamanho, qtd: 1,
      variacao: (produto.variacaoPorTamanho && produto.variacaoPorTamanho[tamanho]) || tamanho,
      maximo: Number.isFinite(maximo) ? maximo : null
    };
  }
  function alterarQuantidade(indice, delta) {
    const item = estado.carrinho[indice];
    if (!item) return;
    if (delta > 0 && item.maximo && item.qtd >= item.maximo) { mostrarToast('Só temos ' + item.maximo + ' nesse tamanho'); return; }
    item.qtd += delta;
    if (item.qtd <= 0) estado.carrinho.splice(indice, 1);
    gravarLista(CHAVE_CARRINHO, estado.carrinho);
    renderizarCarrinho();
  }
  function textoEntrega() {
    const f = estado.frete;
    if (!f) return '';
    const local = 'CEP ' + formatarCep(f.cep) + (f.local ? ' (' + f.local + ')' : '');
    const opcao = opcaoEscolhida();
    if (!opcao) return 'Entrega: ' + local + ' — frete a combinar';
    return 'Entrega: ' + local + '\nFrete: ' + opcao.nome + ' — ' + (valorFrete() === 0 ? 'Grátis' : formatarPreco(valorFrete())) + (opcao.prazo ? ' (' + opcao.prazo + ' dias úteis)' : '');
  }
  function finalizarPeloWhatsapp() {
    if (!estado.carrinho.length) { mostrarToast('Seu carrinho está vazio. Adicione uma peça primeiro.'); return; }
    const regiao = $('regiao-carrinho').value;
    if (!regiao) { mostrarToast('Escolha sua região para o atendimento'); return; }
    definirRegiao(regiao);
    const nome = $('nome-carrinho').value.trim();
    try { localStorage.setItem(CHAVE_NOME, nome); } catch (e) { /* ignora */ }
    const codigo = gerarCodigoPedido();
    const linhas = estado.carrinho.map((i) => '• ' + i.qtd + 'x ' + i.nome + ' (Tam. ' + i.tamanho + ') — ' + formatarPreco(i.preco * i.qtd));
    const entrega = textoEntrega();
    const mensagem = 'Olá' + (nome ? ', sou ' + nome : '') + '! Quero fazer este pedido (#' + codigo + '):\n\n' + linhas.join('\n') + (entrega ? '\n\n' + entrega : '') + '\n\nTotal: ' + formatarPreco(totalCarrinho() + valorFrete());
    // Abre o WhatsApp antes (senão o navegador bloqueia o popup) e avisa o sistema em segundo plano.
    window.open(linkWhatsapp(mensagem, regiao), '_blank', 'noopener');
    const escolhida = opcaoEscolhida();
    const frete = escolhida ? { servico: escolhida.nome, valor: valorFrete(), prazo: escolhida.prazo, cep: estado.frete.cep } : null;
    enviarPedido({ codigo: codigo, itens: estado.carrinho, cliente: nome, regiao: NOME_REGIAO[regiao] || '', frete: frete }).catch(() => { /* o pedido segue pelo WhatsApp */ });
  }

  /* ---------- Gavetas e modal ---------- */
  function fecharTudo() {
    document.querySelectorAll('.gaveta').forEach((g) => { g.classList.remove('aberta'); g.setAttribute('aria-hidden', 'true'); });
    $('sobreposicao').classList.remove('ativa');
    $('modal-produto').hidden = true;
  }
  function abrirGaveta(id) {
    fecharTudo();
    $(id).classList.add('aberta');
    $(id).setAttribute('aria-hidden', 'false');
    $('sobreposicao').classList.add('ativa');
  }
  function abrirModal(id) {
    const p = achar(id);
    if (!p) return;
    fecharTudo();
    $('conteudo-modal').innerHTML =
      '<button class="modal__fechar" data-fechar-modal aria-label="Fechar">✕</button>' +
      '<img src="' + imagemProduto(p) + '" alt="' + escaparHtml(p.nome) + '">' +
      '<div class="modal__info produto" data-id="' + p.id + '"><div class="produto__etiquetas" style="position:static">' + htmlEtiquetas(p) + '</div>' +
      '<h3 class="secao__titulo" style="font-size:1.5rem">' + escaparHtml(p.nome) + '</h3>' + htmlPrecos(p) + htmlCondicoes(p) +
      '<div class="produto__tamanhos">' + htmlTamanhos(p) + '</div>' +
      (p.esgotado ? '<button class="botao botao--primario botao--bloco" disabled>Esgotado</button>' : '<button class="botao botao--primario botao--bloco" data-adicionar>Adicionar ao carrinho</button>') +
      '<p class="produto__condicoes">Modelagem oversized unissex.</p></div>';
    $('modal-produto').hidden = false;
  }

  /* ---------- Eventos ---------- */
  function aoClicarProduto(e) {
    const cartao = e.target.closest('.produto');
    if (!cartao) return;
    const id = cartao.dataset.id;
    const bolinha = e.target.closest('[data-cor-id]');
    if (bolinha) { trocarCor(bolinha.dataset.corId); return; }
    if (e.target.dataset.tamanho) {
      estado.tamanhosEscolhidos[id] = e.target.dataset.tamanho;
      document.querySelectorAll('.produto[data-id="' + id + '"] .tamanho').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tamanho === e.target.dataset.tamanho)));
    } else if (e.target.closest('[data-favoritar]')) alternarFavorito(id);
    else if (e.target.hasAttribute('data-adicionar')) adicionarAoCarrinho(id);
    else if (e.target.closest('[data-rapida]')) abrirModal(id);
  }
  function aoClicarGavetas(e) {
    const d = e.target.dataset;
    if (d.mais !== undefined) alterarQuantidade(Number(d.mais), 1);
    else if (d.menos !== undefined) alterarQuantidade(Number(d.menos), -1);
    else if (d.remover !== undefined) alterarQuantidade(Number(d.remover), -999);
    else if (d.desfavoritar) alternarFavorito(d.desfavoritar);
    else if (d.rapidaFav !== undefined) abrirModal(e.target.closest('[data-id]').dataset.id);
  }
  function iniciarEventos() {
    document.addEventListener('click', aoClicarProduto);
    $('lista-carrinho').addEventListener('click', aoClicarGavetas);
    $('lista-favoritos').addEventListener('click', aoClicarGavetas);
    $('abrir-carrinho').addEventListener('click', () => abrirGaveta('gaveta'));
    $('abrir-favoritos').addEventListener('click', () => abrirGaveta('gaveta-favoritos'));
    document.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', fecharTudo));
    $('sobreposicao').addEventListener('click', fecharTudo);
    $('modal-produto').addEventListener('click', (e) => { if (e.target === $('modal-produto') || e.target.hasAttribute('data-fechar-modal')) fecharTudo(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharTudo(); });
    $('limpar-carrinho').addEventListener('click', () => { estado.carrinho = []; gravarLista(CHAVE_CARRINHO, []); renderizarCarrinho(); });
    $('finalizar-whatsapp').addEventListener('click', finalizarPeloWhatsapp);
    $('calcular-frete').addEventListener('click', calcularFrete);
    $('cep-carrinho').addEventListener('input', (e) => {
      e.target.value = formatarCep(e.target.value);
      /* CEP mudou: o frete antigo não vale mais */
      if (estado.frete && e.target.value.replace(/\D/g, '') !== estado.frete.cep) { estado.frete = null; renderizarFrete(); }
    });
    $('cep-carrinho').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); calcularFrete(); } });
    $('frete-resultado').addEventListener('change', (e) => {
      if (e.target.name === 'frete-opcao' && estado.frete) { estado.frete.escolhida = Number(e.target.value); renderizarFrete(); }
    });
    try { $('cep-carrinho').value = formatarCep(localStorage.getItem(CHAVE_CEP) || ''); } catch (e) { /* ignora */ }
    $('filtros').addEventListener('click', (e) => {
      const t = e.target.dataset.filtroTamanho;
      if (!t) return;
      estado.tamanho = estado.tamanho === t ? '' : t;
      renderizarFiltros();
      renderizarSecoes();
    });
  }

  function iniciarBusca() {
    $('form-busca').addEventListener('submit', (e) => {
      e.preventDefault();
      estado.busca = $('campo-busca').value;
      renderizarSecoes();
      if (!estado.busca.trim()) return;
      if (document.body.classList.contains('ver-catalogo')) location.hash = '#resultados';
      else $('resultados').scrollIntoView({ behavior: 'smooth' });
    });
    $('campo-busca').addEventListener('input', (e) => { if (!e.target.value) { estado.busca = ''; renderizarSecoes(); } });
    $('limpar-busca').addEventListener('click', () => { $('campo-busca').value = ''; estado.busca = ''; renderizarSecoes(); });
  }

  /* ---------- Interações gerais ---------- */
  function observarFadeIn() {
    const observador = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visivel'); observador.unobserve(e.target); } });
    }, { threshold: LIMIAR_VISIBILIDADE });
    document.querySelectorAll('.fade-in:not(.visivel)').forEach((el) => observador.observe(el));
  }
  function iniciarNavbar() {
    const navbar = $('navbar');
    const aoRolar = () => navbar.classList.toggle('rolando', window.scrollY > SCROLL_NAVBAR_PX);
    window.addEventListener('scroll', aoRolar, { passive: true });
    aoRolar();
    const botao = $('botao-menu');
    const alternar = (abrir) => { $('menu-principal').classList.toggle('aberto', abrir); botao.setAttribute('aria-expanded', String(abrir)); };
    botao.addEventListener('click', () => alternar(botao.getAttribute('aria-expanded') !== 'true'));
    $('menu-principal').addEventListener('click', (e) => { if (e.target.tagName === 'A') alternar(false); });
  }
  function iniciarNewsletter() {
    $('form-newsletter').addEventListener('submit', (e) => {
      e.preventDefault();
      const email = $('email-newsletter');
      if (!email.value || !email.checkValidity()) { mostrarToast('Digite um e-mail válido'); return; }
      if (!$('lgpd-newsletter').checked) { mostrarToast('Aceite a política de privacidade'); return; }
      /* TODO: integrar EmailJS/Mailchimp. Por ora só confirma. */
      email.value = '';
      mostrarToast('Você está na lista!');
    });
  }
  function iniciarCookies() {
    const banner = $('banner-cookies');
    const decidir = (v) => { try { localStorage.setItem(CHAVE_COOKIES, v); } catch (e) { /* ignora */ } banner.style.display = 'none'; };
    let salvo = null;
    try { salvo = localStorage.getItem(CHAVE_COOKIES); } catch (e) { /* ignora */ }
    if (!salvo) banner.style.display = 'flex';
    $('aceitar-cookies').addEventListener('click', () => decidir('aceito'));
    $('recusar-cookies').addEventListener('click', () => decidir('recusado'));
  }
  function marcarRegiaoAtual() {
    document.querySelectorAll('#escolha-atendimento [data-regiao]').forEach((b) => {
      b.classList.toggle('botao--primario', b.dataset.regiao === estado.regiao);
      b.classList.toggle('botao--contorno', b.dataset.regiao !== estado.regiao);
    });
  }
  function abrirAtendimento(regiao) {
    definirRegiao(regiao);
    $('escolha-atendimento').hidden = true;
    window.open(linkWhatsapp('Olá! Vim pelo site da LINOVÉ.', regiao), '_blank', 'noopener');
  }
  function aoClicarAtendimento(e) {
    e.preventDefault();
    marcarRegiaoAtual();
    $('escolha-atendimento').hidden = !$('escolha-atendimento').hidden;
  }
  function iniciarWhatsapp() {
    try { estado.regiao = localStorage.getItem(CHAVE_REGIAO) || ''; } catch (e) { estado.regiao = ''; }
    $('regiao-carrinho').value = estado.regiao;
    $('regiao-carrinho').addEventListener('change', (e) => definirRegiao(e.target.value));
    $('whatsapp-flutuante').addEventListener('click', aoClicarAtendimento);
    $('link-whatsapp-rodape').addEventListener('click', aoClicarAtendimento);
    $('escolha-atendimento').addEventListener('click', (e) => { if (e.target.dataset.regiao) abrirAtendimento(e.target.dataset.regiao); });
  }

  /** Tira do carrinho salvo o que não está mais à venda (esgotou ou saiu do site). */
  function validarCarrinho() {
    const valido = (i) => { const p = achar(i.id); return p && p.tamanhos.includes(i.tamanho); };
    estado.carrinho = estado.carrinho.filter(valido);
    gravarLista(CHAVE_CARRINHO, estado.carrinho);
  }
  /** Aviso do topo e textos dos benefícios, vindos do painel do dono (textContent: nunca interpreta HTML). */
  function aplicarConfigSite() {
    const config = lerConfig();
    const aviso = $('aviso-topo');
    const ativo = Boolean(config.aviso && config.aviso.ativo && config.aviso.texto);
    aviso.hidden = !ativo;
    if (ativo) aviso.textContent = config.aviso.texto;
    (config.beneficios || []).forEach((item, i) => {
      const titulo = document.querySelector('[data-beneficio-titulo="' + i + '"]');
      const sub = document.querySelector('[data-beneficio-sub="' + i + '"]');
      if (titulo && item.titulo) titulo.textContent = item.titulo;
      if (sub && item.sub) sub.textContent = item.sub;
    });
    aplicarTextosInicio(config.textos || {});
    aplicarProporcaoFotos(config.fotoProporcao);
  }

  /** Formato do quadro das fotos (escolhido no sistema). Valor desconhecido ou "auto" mantém o visual de fábrica. */
  function aplicarProporcaoFotos(proporcao) {
    const raiz = document.documentElement;
    const valido = /^\d{1,2}:\d{1,2}$/.test(String(proporcao || ''));
    if (!valido) { raiz.removeAttribute('data-foto-proporcao'); raiz.style.removeProperty('--foto-proporcao'); return; }
    raiz.style.setProperty('--foto-proporcao', String(proporcao).replace(':', ' / '));
    raiz.setAttribute('data-foto-proporcao', proporcao);
  }

  /** Textos do início editados no sistema (tela Site). Só troca o que veio preenchido. */
  function textoValido(valor, limite) {
    return typeof valor === 'string' && valor.trim() ? valor.trim().slice(0, limite) : '';
  }
  function definirLinhas(elemento, linha1, linha2) {
    if (!elemento || !linha1) return;
    elemento.textContent = '';
    elemento.appendChild(document.createTextNode(linha1));
    if (linha2) { elemento.appendChild(document.createElement('br')); elemento.appendChild(document.createTextNode(linha2)); }
  }
  function aplicarTextosInicio(t) {
    const heroInicio = textoValido(t.heroLinha1, 30);
    const heroDestaque = textoValido(t.heroLinha2, 30);
    const titulo = document.querySelector('.hero__titulo');
    if (titulo && heroInicio && heroDestaque) {
      titulo.textContent = '';
      const destaque = document.createElement('em');
      destaque.textContent = heroDestaque;
      titulo.append(document.createTextNode(heroInicio + ' '), destaque, document.createTextNode('.'));
    }
    const subtitulo = textoValido(t.heroSubtitulo, 240);
    if (subtitulo) document.querySelector('.hero__subtitulo').textContent = subtitulo;
    definirLinhas(document.querySelector('#identidade .secao__titulo'), textoValido(t.identidadeLinha1, 30), textoValido(t.identidadeLinha2, 30));
    const texto = textoValido(t.identidadeTexto, 600);
    if (texto) document.querySelector('#identidade .texto-longo').textContent = texto;
    definirLinhas(document.querySelector('.cta__titulo'), textoValido(t.ctaLinha1, 40), textoValido(t.ctaLinha2, 50));
  }
  async function carregarCatalogo() {
    estado.produtos = await carregarProdutos();
    aplicarConfigSite();
    estado.carregando = false;
    estado.numeros = {};
    agruparPorProduto(estado.produtos).forEach((grupo, i) => { estado.numeros[chaveProduto(grupo[0])] = i + 1; });
    validarCarrinho();
    renderizarFiltros();
    renderizarPainelFiltros();
    renderizarMenuProdutos();
    renderizarCategorias();
    renderizarSecoes();
    renderizarCarrinho();
    atualizarFavoritosUi();
  }

  function iniciar() {
    estado.produtos = [];
    try { $('nome-carrinho').value = localStorage.getItem(CHAVE_NOME) || ''; } catch (e) { /* ignora */ }
    estado.carrinho = lerLista(CHAVE_CARRINHO);
    estado.favoritos = lerLista(CHAVE_FAVORITOS);
    $('ano-atual').textContent = new Date().getFullYear();
    renderizarFiltros();
    renderizarSecoes();
    renderizarCarrinho();
    atualizarFavoritosUi();
    iniciarNavbar();
    iniciarEventos();
    iniciarBusca();
    iniciarCatalogo();
    iniciarMenuProdutos();
    aplicarVista();
    iniciarNewsletter();
    iniciarCookies();
    iniciarWhatsapp();
    observarFadeIn();
    carregarCatalogo();
  }

  iniciar();
})();
