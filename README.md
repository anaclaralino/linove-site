# Projeto-Linove (LINOVÉ — Streetwear)

Loja dark/urbana com filtros, carrinho, pedido via WhatsApp e painel admin.

## Rodar
Abra `index.html` no navegador (sem build). Área do dono (escondida, sem link no site): `painel-x7k29q.html` — entra com o e-mail e senha do sistema de vendas. Guarde esse endereço só pra você.

## Integração com o sistema de vendas
- `assets/js/vitrine.js` lê `vitrine/linove/produtos` no Firebase (projeto do sistema) e envia o carrinho para `lojas/linove/pedidosSite`.
- Produtos: cadastrar no sistema → etapa **Site** (foto, Mostrar no site, preço antigo, destaque, novo). Só aparecem tamanhos/cores com estoque.
- Pedidos: o cliente finaliza pelo WhatsApp e o pedido cai em **Vendas → Pedidos do site** para virar venda.
- Abrir via servidor (ex.: Vercel ou `npx serve`) — módulos JS não rodam em `file://`.

## Deploy
npm i -g vercel && vercel --prod

## Configurações pendentes
- [ ] WhatsApp: definir no painel (Configurações) — hoje 5585999999999
- [ ] Nome/logo reais (trocar "LINOVÉ" no HTML)
- [ ] Fotos reais dos produtos (painel → Foto)
- [ ] Newsletter: integrar EmailJS/Mailchimp (main.js, `iniciarNewsletter`)
- [ ] Domínio, canonical e og:image
- [ ] E-mail do DPO em privacidade.html

## Importante
Produtos, carrinho e login do painel usam `localStorage` — servem para demonstração
e funcionam só no navegador de quem cadastrou. Para uso real (produtos visíveis a todos
os clientes + login seguro) migre `assets/js/dados.js` e o login para Firebase/Supabase.

## Frete (Melhor Envio) — Netlify
Função: `netlify/functions/frete.js` (rota `/api/frete`, definida em `netlify.toml`). Variáveis em Site configuration > Environment variables:
- `MELHOR_ENVIO_TOKEN` — token do Melhor Envio (permissão shipping-calculate)
- `CEP_ORIGEM` — hoje `05884150`; quando mudar o envio, trocar para `60821010` e fazer novo deploy
- `PESO_KG`, `LARGURA_CM`, `ALTURA_CM`, `COMPRIMENTO_CM` — medidas de 1 peça (opcional)

Depois do deploy, colocar a URL em `assets/js/dados.js` → `freteApi` (ex.: `https://SEU-SITE.netlify.app/api/frete`).
Deploy com função: `npm i -g netlify-cli`, `netlify login`, `netlify deploy --prod` (arrastar a pasta no navegador publica só o site, sem a função).
