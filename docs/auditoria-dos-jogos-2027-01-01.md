# Auditoria de todos os mini-games, 01/01/2027

**O que foi feito:** os 51 jogos do Solo, abertos e fotografados no computador e no celular (390 px) por
`e2e/auditoria-de-todos.mjs`. Seis revisores, um por família, deram notas só pelas fotos, com a mesma régua: a Caça antiga = 5, a
Caça revisada = 8. **Nada foi mudado nos jogos.** As folhas de fotos: `e2e/fotos/auditoria-de-todos/folhas/`.

**O que isto não mede:** se é divertido. Ninguém jogou com gente. Cada jogo foi visto por ~15 s, com um robô ou cliques às cegas;
som, finais de partida e ondas avançadas não foram vistos. Em Minigolfe, Ponte, Damas, Xadrez, Sudoku, Palavra secreta e Bichos o
robô quase não jogou, e a nota de tensão deles é a menos segura. Diferença de meio ponto entre dois jogos não quer dizer nada. Stop e
Desenha e adivinha ficaram de fora (só existem na sala, com gente).

## O resumo

- **Nenhum jogo, fora a Caça revisada, chega a 7.** A maioria fica entre 4 e 5,5: funciona, mas parece amador.
- **A causa principal é comum, não é de cada jogo.** Os seis revisores, sem se falarem, apontaram as mesmas quatro coisas:
  1. **No celular o jogo é uma tirinha:** a cena ocupa de 10% a 25% da tela, com o quarto atrás e espaço morto embaixo.
  2. **O jogo parece um formulário:** placar, vida, teclas e "Encerrar partida" ficam fora da cena, num painel preto.
  3. **As telas de escolha são grades de botões**, sem imagem do jogo nem um "Jogar" que se destaque.
  4. **Perder não aparece:** o que está em jogo é um número no canto, e a cena não muda.
- Por isso, consertar jogo por jogo primeiro seria pagar 50 vezes pelo mesmo problema.

## A ordem que eu seguiria

1. **Defeitos já (1 a 2 dias).** A lista abaixo.
2. **A moldura comum.** Tela cheia deitada no celular, placar dentro da cena e um rodapé só com ícones, num componente que todos os
   jogos usem, tirado do que a Caça revisada já tem. Levanta uns 30 jogos de uma vez. É a obra que mais rende.
3. **A tela de escolha comum:** a miniatura da cena, um "Jogar" em destaque com a opção de fábrica, e o resto recolhido.
4. **O motor dos quizzes:** uma obra, sete jogos, e são das notas mais baixas.
5. **Um jogo de cada vez, pela skill `revisao-de-jogo`:** O chefe da turma (o mais barato), Esquadrilha, Masmorra, Duelo de
   aviõezinhos, Mancala com a câmera comum das mesas, Festa (os microjogos valem também para o Tabuleiro da turma).
6. **Por último, os caros:** Futebol, Ringue e Bichos pedem arte e câmera novas. Antes, vale decidir se ficam na estante.

## Defeitos

Conferidos nas fotos ou no código, e **CONSERTADOS no mesmo dia** (os nomes dos monstros em inglês são decisão, não defeito):

| Jogo | Defeito |
|---|---|
| Ringue, Masmorra | No celular, o último botão de ação sai cortado pela borda do painel |
| Quizzes (os sete) | No celular as colunas saem cortadas; em Dinossauros, no computador também |
| **Monstros, Dinossauros** | **Itens com todos os dados iguais:** 79 dos 302 monstros e 10 dos 73 dinossauros. O chute fica todo verde e está errado, sem como deduzir o certo |
| Colorir | No celular, Baixar, Compartilhar e Pintar junto ficam abaixo da dobra: só aparecem rolando o painel |
| Xadrez | O rei ao lado do nome é um borrão escuro no fundo escuro |
| Bichos, Horta em cascata | No celular, instrução de teclado ("Setas ou WASD", "Espaço para trocar") |

Apontados pelos revisores, a confirmar ao consertar:

| Jogo | Defeito |
|---|---|
| Ponte | A ajuda de teclas cobre os botões de peças no começo |
| Planador | O minimapa fica no meio da tela, em cima do anel a atravessar |
| Duelo, Regata, Futebol | Nomes uns sobre os outros, ilegíveis |
| Corrida, Jato, Balão, Gincana, Rota Estelar, Torre, Pulo | No celular, os botões cobrem o personagem ou o minimapa |
| Carrinhos | No celular, o "Começar" da escolha sai cortado |
| Festa, Tabuleiro da turma | A fila do placar corta jogadores (no celular, a própria pessoa) |
| Minigolfe 3D | "Rodada 1 de 8" antes de escolher o percurso, mesmo nos de 9 e 6 buracos |
| Batalha naval | A grade some em trechos do mar; o histórico diz "F7", mas o mar não tem letras nem números |
| Capitais | "1 / Até sobrar um" parece "1 rodada"; uma árvore cobre a placa "AM" |
| Problemas de xadrez | "… nome" solto embaixo da Dica |
| Dominó | Painel cinza quase vazio embaixo da mesa; o adversário aparece duas vezes |
| Ringue | Quando o adversário cai, as luvas ficam flutuando |
| Trânsito | Os veículos aparecem flutuando fora da maquete ao entrar |
| Rota Estelar | Emenda reta no chão, com a cratera cortada |
| Bichos | No computador, as setas de toque cobrem o mapa |

## As notas, da mais baixa à mais alta

Esforço: P = horas, M = um dia, G = vários dias. "Cel." é o conforto no celular.

| Jogo | Geral | Cel. | A ideia central | Esf. |
|---|---|---|---|---|
| Monstros de fantasia | 3 | 2,5 | ver o motor dos quizzes | – |
| Futebol dos coelhos | 3,5 | 3 | Câmera perto, seguindo a bola, com coelhos de corpo inteiro 3 a 4 vezes maiores | G |
| Dinossauros | 3,5 | 2,5 | ver o motor dos quizzes | – |
| Festa dos coelhos | 4 | 5 | Um palco único de festa, com os coelhos dos competidores embaixo, reagindo | G |
| Bichos da Toca | 4 | 4 | Câmera próxima, o bicho andando atrás do coelho e sempre um objetivo à vista | G |
| Masmorra da Toca | 4 | 2 | Escuridão e luz: o coelho leva a luz, as tochas acendem ao limpar a sala | M |
| Ringue da Toca | 4 | 2 | Lutadores redesenhados de frente, com poses de aviso, golpe e queda | G |
| Esquadrilha da toca | 4 | 6 | Separar céu e chão: chão escuro, nave, pragas e tiros maiores e com contorno | M |
| Duelo de aviõezinhos | 4 | 3 | O mesmo: horta esmaecida, sombra, aviões maiores com a cor do dono | M |
| Mancala | 4 | 3 | O tabuleiro enche o quadro, e o monte de pedras crescendo é o placar | M |
| Animais, Elementos, Mitologia | 4 | 2,5 | ver o motor dos quizzes | – |
| Comando Cenoura | 4,5 | 3 | Inverter o contraste: floresta fria e recuada, tiros e inimigos luminosos | M |
| A torre do celeiro | 4,5 | 3 | A subida conta uma história: cada andar muda até chegar ao céu | M |
| Carrinhos da toca | 4,5 | 4 | A câmera segue o carro, com a tremida e a faixa da curva grandes | M |
| Planador da toca | 4,5 | 4 | Voar pelo mundo, não pelo mapa: anéis grandes ligados por um rastro de vento | P/M |
| Batalha naval | 4,5 | 3 | Um mar de cada vez, com a câmera indo e voltando a cada tiro | M |
| Cinco em linha | 4,5 | 4 | A linha que nasce: três e quatro seguidas ganham um fio de luz | P |
| Problemas de xadrez | 4,5 | 5,5 | Uma trilha de cinco casas que acende no acerto e racha no erro | P |
| Dominó | 4,5 | 5 | Tudo na mesa: o tempo na borda do feltro, as pontas brilhando com o número | M |
| Países, Estados do Brasil | 4,5 | 2,5 | ver o motor dos quizzes | – |
| Briga na horta | 5 | 4 | A horta é o que se defende: os bichos comem os canteiros | M |
| Tabuleiro da turma | 5 | 4 | A câmera acompanha quem joga, com o coelho grande e o dado sobre ele | M |
| Cozinha da toca | 5 | 3 | Só o que o cardápio pede, e a estação do próximo passo acende | M |
| Horta em cascata | 5 | 5 | O poço vira canteiro numa cena, com linha de perigo e o coelho reagindo | M |
| Palavra secreta | 5 | 6 | A sequência é o que está em jogo: uma fileira de cenouras que se perde à vista | M |
| Sudoku | 5 | 5,5 | Nove canteiros que florescem ao fechar | M |
| Capitais | 5 | 4 | A câmera segue a vez e para na casa, com a placa grande | M |
| O chefe da turma | 5,5 | 4 | O torrão é o protagonista: grande, brilhando, carregado acima da cabeça | P |
| Pulo do coelho | 5,5 | 4 | Dar corpo ao coelho: corrida, subida, queda e pouso de perfil | M |
| Corrida dos coelhos | 5,5 | 3 | Nunca correr sozinho: o fantasma da medalha seguinte à frente | M |
| Estoura-balão | 5,5 | 3 | A arena encolhe com o tempo (muda a regra) | G |
| Gincana da toca | 5,5 | 3,5 | A queda é o assunto: um lugar lá embaixo e a câmera mais perto | M |
| Minigolfe 3D | 5,5 | 5 | Cartão de campo: a vista de cima do percurso, com nome e recorde | M |
| Rota Estelar | 5,5 | 3 | O centro da tela é do inimigo: alas menores, mira grossa, uma cor só dele | M |
| Trânsito da toca | 5,5 | 4,5 | Aproximar o cruzamento, e a impaciência aparece no próprio carro | M |
| Ponte da toca | 5,5 | 3,5 | Começar com a primeira peça sugerida e os apoios pulsando | M |
| Damas | 5,5 | 6 | As peças comidas empilhadas na borda são o placar | M |
| Xadrez | 5,5 | 5 | Câmera mais alta e próxima, capturadas na borda, o rei em xeque iluminado | M |
| Regata da toca | 6 | 4 | A rota desenhada na água, com o pelotão colado | M |
| Rolê do coelho | 6 | 5 | Um objetivo por vez na tela, e o combo ao lado do coelho | M |
| Lendas da Toca | 6 | 5 | Mostrar o que cada inimigo vai fazer na rodada | M |
| Pinball da Horta | 6 | 6,5 | A horta brota a cada missão cumprida | M |
| Tocas e Torres | 6 | 5 | O painel nunca fica vazio: sugere o próximo passo | M |
| Coelhos a jato | 6,5 | 3 | A energia é o jogo: a barra junto da nave, que racha quando baixa | M |
| Truco | 6,5 | 6,5 | A aposta mora na mesa: os tentos crescem e o feltro esquenta | M |
| Qual é o tamanho? | 6,5 | 6,5 | Um palco com régua, e o objeto cresce do palpite ao real | M |
| Colorir da toca | 6,5 | 6 | Um caderno: miniaturas das páginas como você as deixou | M |
| **Caça às pragas (revisada, sem publicar)** | **8** | 6,5 | a horta é o placar | feita |

**O motor dos quizzes:** o item secreto vira um cartão-silhueta no centro, que se preenche com cada coluna descoberta e vira com a
figura no acerto. Os chutes são o histórico embaixo. Esforço M; G com figuras por tema.

**O que já está bom e não se mexe:** a tensão do Truco, as figuras do Tamanho, a cidade neon do Jato, a água da Regata, o
toupeira-rei do Chefe, o formato em pé do Pinball, o teclado da Palavra secreta, a bússola dos Países.
