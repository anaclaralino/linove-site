/* Painel do dono da LINOVÉ.
   Entra com o mesmo e-mail e senha do sistema de vendas (Firebase Auth). As regras do
   Firestore só deixam gravar quem está vinculado à loja "linove", então mesmo que
   alguém abra esta página, não consegue alterar nada. */
(function () {
  'use strict';

  const LOJA_ID = 'linove';
  const NOME_APP = 'linove-admin';
  const QUANTIDADE_BENEFICIOS = 4;
  const DURACAO_TOAST_MS = 2400;
  const DIGITOS_MINIMOS_WHATSAPP = 12;
  const PADRAO = {
    aviso: { ativo: false, texto: '' },
    descontoPix: 5,
    parcelas: 3,
    whatsappNorteNordeste: '5585999802312',
    whatsappDemais: '5511961569828',
    beneficios: [
      { titulo: 'Envio para todo o Brasil', sub: 'Frete grátis acima de R$ 299' },
      { titulo: 'Parcele em até 3x', sub: 'Sem juros no cartão' },
      { titulo: '5% off no Pix', sub: 'Pagamento à vista' },
      { titulo: 'Primeira troca grátis', sub: 'Em até 7 dias' }
    ]
  };
  const MENSAGENS_ERRO = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas. Espere um pouco e tente de novo.',
    'auth/network-request-failed': 'Sem internet. Tente de novo.',
    'permission-denied': 'Este e-mail não é o dono da loja, então não pode salvar.'
  };

  const $ = (id) => document.getElementById(id);
  const aplicativo = firebase.initializeApp(window.configuracaoFirebase, NOME_APP);
  const autenticacao = aplicativo.auth();
  const configRef = aplicativo.firestore().collection('vitrine').doc(LOJA_ID).collection('config').doc('site');

  function mostrarToast(texto) {
    const toast = $('toast');
    toast.textContent = texto;
    toast.classList.add('visivel');
    setTimeout(() => toast.classList.remove('visivel'), DURACAO_TOAST_MS);
  }

  function traduzirErro(erro) {
    return MENSAGENS_ERRO[erro && erro.code] || 'Algo deu errado. Tente de novo.';
  }

  /* ---------- Telas ---------- */
  function mostrarTela(logado) {
    $('tela-login').hidden = logado;
    $('tela-painel').hidden = !logado;
  }

  /* ---------- Login ---------- */
  async function aoEntrar(evento) {
    evento.preventDefault();
    $('erro-login').textContent = '';
    $('botao-entrar').disabled = true;
    try {
      await autenticacao.signInWithEmailAndPassword($('email').value.trim(), $('senha').value);
      $('senha').value = '';
    } catch (erro) {
      $('erro-login').textContent = traduzirErro(erro);
    } finally {
      $('botao-entrar').disabled = false;
    }
  }

  /* ---------- Formulário ---------- */
  function htmlBeneficio(item, indice) {
    return '<div class="campo-linha">' +
      '<label class="campo">Título ' + (indice + 1) + '<input class="campo__entrada" data-b-titulo maxlength="40"></label>' +
      '<label class="campo">Descrição<input class="campo__entrada" data-b-sub maxlength="50"></label></div>';
  }

  function montarBeneficios() {
    $('lista-beneficios').innerHTML = PADRAO.beneficios.map(htmlBeneficio).join('');
  }

  function preencher(config) {
    const dados = Object.assign({}, PADRAO, config);
    $('aviso-ativo').checked = Boolean(dados.aviso && dados.aviso.ativo);
    $('aviso-texto').value = (dados.aviso && dados.aviso.texto) || '';
    $('desconto-pix').value = dados.descontoPix;
    $('parcelas').value = dados.parcelas;
    $('whatsapp-ne').value = dados.whatsappNorteNordeste;
    $('whatsapp-sul').value = dados.whatsappDemais;
    const titulos = document.querySelectorAll('[data-b-titulo]');
    const subs = document.querySelectorAll('[data-b-sub]');
    PADRAO.beneficios.forEach((padrao, i) => {
      const atual = (dados.beneficios && dados.beneficios[i]) || padrao;
      titulos[i].value = atual.titulo;
      subs[i].value = atual.sub;
    });
  }

  function lerFormulario() {
    const titulos = document.querySelectorAll('[data-b-titulo]');
    const subs = document.querySelectorAll('[data-b-sub]');
    return {
      aviso: { ativo: $('aviso-ativo').checked, texto: $('aviso-texto').value.trim() },
      descontoPix: Number($('desconto-pix').value),
      parcelas: Math.trunc(Number($('parcelas').value)),
      whatsappNorteNordeste: $('whatsapp-ne').value.replace(/\D/g, ''),
      whatsappDemais: $('whatsapp-sul').value.replace(/\D/g, ''),
      beneficios: Array.from({ length: QUANTIDADE_BENEFICIOS }, (_, i) => ({
        titulo: titulos[i].value.trim(), sub: subs[i].value.trim()
      }))
    };
  }

  function validar(config) {
    if (config.aviso.ativo && !config.aviso.texto) return 'Escreva o texto do aviso ou desligue ele.';
    if (!(config.descontoPix >= 0 && config.descontoPix <= 50)) return 'Desconto do Pix entre 0 e 50%.';
    if (!(config.parcelas >= 1 && config.parcelas <= 12)) return 'Parcelas entre 1 e 12.';
    const numeros = [config.whatsappNorteNordeste, config.whatsappDemais];
    if (numeros.some((n) => n.length < DIGITOS_MINIMOS_WHATSAPP)) return 'WhatsApp inválido (use 55 + DDD + número).';
    if (config.beneficios.some((b) => !b.titulo)) return 'Os benefícios precisam de título.';
    return '';
  }

  async function aoSalvar(evento) {
    evento.preventDefault();
    const config = lerFormulario();
    const erro = validar(config);
    $('erro-form').textContent = erro;
    if (erro) return;
    $('botao-salvar').disabled = true;
    try {
      await configRef.set(config);
      mostrarToast('Salvo! Já vale no site.');
    } catch (falha) {
      $('erro-form').textContent = traduzirErro(falha);
    } finally {
      $('botao-salvar').disabled = false;
    }
  }

  async function carregarConfig() {
    try {
      const doc = await configRef.get();
      preencher(doc.exists ? doc.data() : {});
    } catch (erro) {
      preencher({});
    }
  }

  /* ---------- Início ---------- */
  function iniciar() {
    montarBeneficios();
    $('form-login').addEventListener('submit', aoEntrar);
    $('form-config').addEventListener('submit', aoSalvar);
    $('sair').addEventListener('click', () => autenticacao.signOut());
    autenticacao.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {});
    autenticacao.onAuthStateChanged((usuario) => {
      mostrarTela(Boolean(usuario));
      if (usuario) carregarConfig();
    });
  }

  iniciar();
})();
