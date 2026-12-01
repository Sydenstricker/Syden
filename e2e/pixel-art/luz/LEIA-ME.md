# A luz nos sprites: o piloto da Masmorra (01/12/2026)

Pedido dele, com o **Pixel Art Lighter** (moonfell-rpg.com, MIT; a parte que gera os mapas e faz a conta da luz está copiada
em `vendor/`, com a licença). Cinco peças da Masmorra da toca: o chão, o tijolo e a porta (Tiny Dungeon da Kenney), o barril
e o coelho parado (o da Briga). Para cada uma a ferramenta gera o **mapa de normais** e a **máscara de luz**; a cena pequena
de masmorra é iluminada por uma tocha em 6 lugares, pela mesma conta da prévia da ferramenta.

    node e2e/pixel-art/luz/piloto-masmorra.mjs     (saida/: pecas.png, comparativo.png, de-perto.png, cena-*.png)
    SEM_CORRECAO=1 ...                             (os mapas como a ferramenta os entrega, sem a correção abaixo)

As três linhas do `comparativo.png` e do `de-perto.png`: **hoje** (sem luz), **só a tocha** (a mesma luz, superfícies todas
de frente: a que dá para fazer sem mapa nenhum) e **com os mapas**.

## O que se viu

- **A ferramenta crua não serve para peça que se repete.** Ela inclina a superfície lisa de cada peça para um lado e calcula
  a máscara pelo brilho RELATIVO de cada peça: a grade de peças vira quadrados e faixas sob a luz (no chão e na parede).
- **A correção é uma regra só**, por script: as cores lisas (a areia e a face do tijolo) ficam planas e com a máscara cheia,
  em toda peça onde aparecem (o barril traz a areia dele). Sem os quadrados, sobra o que a ferramenta faz bem: as pedras do
  chão com a borda de baixo escura e o lado da tocha claro, as juntas do tijolo e os aros do barril pegando a luz.
- **O ganho dos mapas é real, mas menor que o da tocha.** Quase todo o efeito vem da luz em si (a segunda linha); os mapas
  acrescentam o relevo (a terceira). No coelho (preset de personagem) quase não se vê.
- **O que custaria no jogo:** a Masmorra desenha em canvas 2D, sem luz. A luz por pixel pede um passe na placa (WebGL2, como
  o quarto) ou no processador; os mapas de cada peça saem deste script, sem trabalho à mão.

Ninguém olhou isto num jogo de verdade: é a conta da prévia da ferramenta numa cena montada.

## O vídeo e o quarto (01/12/2026, pedido dele: "não consigo avaliar em foto, preciso de vídeo")

    node e2e/pixel-art/luz/capturar-quarto.mjs   (a cena do quarto de fábrica: dia, a noite de hoje, a noite escura, as peças)
    node e2e/pixel-art/luz/video.mjs quarto      → saida/video-quarto.mp4
    node e2e/pixel-art/luz/video.mjs masmorra    → saida/video-masmorra.mp4
    node e2e/pixel-art/luz/custo-na-placa.mjs    (o custo da conta num shader WebGL2, no Chrome com janela)

Três quadros lado a lado, 8 s, uma luz quente dando a volta: **hoje** | **a luz que anda, sem mapas** | **com os mapas**. No
quarto, os mapas são gerados PEÇA POR PEÇA (os pixels de cada móvel que a página de teste dá), a partir da cor de noite
desfeita (a foto de dia tem o coelho em pé no tapete, que virava um coelho fantasma no relevo do pufe); paredes e chão ficam
planos. A luz soma à noite com o abajur apagado.

**O custo, medido:** em JavaScript no processador, 29 ms por quadro no quarto (512 × 512) e 6 ms na masmorra: não serve a 60
por segundo. Na placa (WebGL2, como o passe da luz do quarto já faz), numa cena de 1024 × 1024 (o salão), numa RTX 3070:
~0,02 ms o passe sem luz, ~0,7 ms com a luz (1, 4 ou 8 luzes custam quase o mesmo: o preço é ler as texturas). O quarto tem
um quarto disso. Placa integrada fraca: chute de 5 a 10× mais, não medido. Os mapas são imagens a mais na memória da placa
(duas por cena).
