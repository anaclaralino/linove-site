/* Função serverless (Netlify) que calcula frete no Melhor Envio.
   O token fica só aqui, em variável de ambiente — nunca no site.

   Variáveis (Netlify > Site configuration > Environment variables):
     MELHOR_ENVIO_TOKEN   token do Melhor Envio (obrigatório)
     CEP_ORIGEM           CEP de onde a loja envia, só números (obrigatório)
     MELHOR_ENVIO_SANDBOX "1" para usar o ambiente de testes (opcional)
     CONTATO_EMAIL        e-mail de contato exigido pelo Melhor Envio (opcional)
     PESO_KG, LARGURA_CM, ALTURA_CM, COMPRIMENTO_CM  medidas de 1 peça (opcionais) */

const PADRAO = { PESO_KG: 0.3, LARGURA_CM: 25, ALTURA_CM: 5, COMPRIMENTO_CM: 30 };
const CABECALHOS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function medida(nome) {
  const valor = Number(process.env[nome]);
  return Number.isFinite(valor) && valor > 0 ? valor : PADRAO[nome];
}
function responder(status, corpo) {
  return { statusCode: status, headers: CABECALHOS, body: corpo === null ? '' : JSON.stringify(corpo) };
}

exports.handler = async function (evento) {
  if (evento.httpMethod === 'OPTIONS') return responder(204, null);
  if (evento.httpMethod !== 'POST') return responder(405, { erro: 'Use POST.' });

  const token = process.env.MELHOR_ENVIO_TOKEN;
  const origem = String(process.env.CEP_ORIGEM || '').replace(/\D/g, '');
  if (!token || origem.length !== 8) return responder(500, { erro: 'Frete não configurado.' });

  let corpo = {};
  try { corpo = JSON.parse(evento.body || '{}'); } catch (e) { return responder(400, { erro: 'Corpo inválido.' }); }
  const destino = String(corpo.cep || '').replace(/\D/g, '');
  const itens = Array.isArray(corpo.itens) ? corpo.itens : [];
  if (destino.length !== 8 || !itens.length) return responder(400, { erro: 'CEP ou itens inválidos.' });

  const produtos = itens.slice(0, 50).map((item, i) => ({
    id: String(i + 1),
    width: medida('LARGURA_CM'),
    height: medida('ALTURA_CM'),
    length: medida('COMPRIMENTO_CM'),
    weight: medida('PESO_KG'),
    insurance_value: Math.max(Number(item.preco) || 0, 0),
    quantity: Math.min(Math.max(parseInt(item.qtd, 10) || 1, 1), 50)
  }));

  const base = process.env.MELHOR_ENVIO_SANDBOX === '1' ? 'https://sandbox.melhorenvio.com.br' : 'https://melhorenvio.com.br';
  try {
    const resposta = await fetch(base + '/api/v2/me/shipment/calculate', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
        'User-Agent': 'Linove (' + (process.env.CONTATO_EMAIL || 'contato@linove.com.br') + ')'
      },
      body: JSON.stringify({ from: { postal_code: origem }, to: { postal_code: destino }, products: produtos })
    });
    const dados = await resposta.json();
    if (!resposta.ok || !Array.isArray(dados)) return responder(502, { erro: 'Falha ao consultar o frete.' });

    const todas = dados
      .filter((s) => !s.error && Number(s.custom_price || s.price) > 0)
      .map((s) => ({
        empresa: (s.company && s.company.name) || '',
        nome: ((s.company && s.company.name) ? s.company.name + ' ' : '') + s.name,
        preco: Number(s.custom_price || s.price),
        prazo: Number(s.custom_delivery_time || s.delivery_time) || null
      }))
      .sort((a, b) => a.preco - b.preco);
    /* Os Correios (PAC/SEDEX) sempre entram; das demais, só as 3 mais baratas */
    const ehCorreios = (o) => /correios/i.test(o.empresa);
    const opcoes = todas.filter(ehCorreios).concat(todas.filter((o) => !ehCorreios(o)).slice(0, 3))
      .sort((a, b) => a.preco - b.preco)
      .map((o) => ({ nome: o.nome, preco: o.preco, prazo: o.prazo }));
    return responder(200, { opcoes });
  } catch (erro) {
    return responder(502, { erro: 'Falha ao consultar o frete.' });
  }
};
