# ladscout-leitor

Lê preços públicos de lojas do Brasil e do Canadá para o [LadScout](https://ladscout.hueara.workers.dev), um site que guarda o
histórico de preços.

- Uma página por vez, com pausa entre os pedidos e respeitando o robots.txt conferido de cada loja.
- Loja que recusa a leitura (HTTP 403 ou 429) não é contornada.
- Nenhuma chave fica no código.

`npm run teste-acesso` lê uma página de cada loja, uma vez, e mostra quais aceitam. Não grava nada.
