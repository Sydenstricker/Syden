---
name: revisao-de-jogo
description: Revisa um mini-game do Syden que parece amador e prova se melhorou. Três revisores de ofícios diferentes veem só as fotos do jogo, a revisão vira uma ideia central (não uma lista de efeitos), e dois juízes comparam antes e depois às cegas. Use quando ele pedir para revisar, melhorar ou amadurecer um jogo, e antes de dar por pronto um jogo novo. A auditoria-de-jogo continua sendo a última etapa antes de ir ao ar.
---

# Revisar um jogo e provar que melhorou

Testada pela primeira vez em 01/01/2027, na Caça às pragas (os dois juízes: 8 a 5 para a revisada).

**De onde veio:** Play2Evolve (arXiv 2611.33457) e Recursive Game Creator (arXiv 2610.08621): quem julga vê a tela e não o
código, e a versão nova só fica se ganhar às cegas da antiga. Do Claude Code Game Studios, a medida deles: 30 documentos antes
do código deram o pior jogo, e 1 documento, o melhor. Então: pouca papelada, jogo filmado, comparação.

## 1. Filme o "antes"

Um e2e leva o jogo da escolha ao fim e fotografa O PAINEL INTEIRO, no computador e no celular (390 × 844), mais as folhas de
quadros e o modo que acaba depressa. Modelo: `e2e/revisao-caca.mjs`. Três cuidados:
- **O piloto joga como gente:** espera uns 800 ms e deixa passar uma em cada quatro. Um piloto perfeito esconde a tensão do jogo.
- **No máximo duas cenas por vez, e `--disable-gpu`.** Uns 75 s no total.
- A mudança nasce atrás de um interruptor no localStorage: as duas versões são filmadas pelo MESMO script.

## 2. Três revisores, sem código e sem a sua opinião

Agentes novos, em paralelo, cada um só com a pasta das fotos: **direção de arte** (unidade, figura e fundo, composição, telas,
e uma bíblia de arte de 10 linhas), **design de jogo** (tensão, consequência, ritmo; só ele lê o arquivo da regra; "prefira tirar
e aprofundar a acrescentar") e **quem abre o jogo pela primeira vez** (começa pelo celular e diz onde desistiria). Cada um dá
notas, problemas em ordem COM a foto que prova, e o que não deve mudar.

## 3. Uma ideia central, não uma lista

Onde os três concordam é o problema. Procure UMA mudança que responda a vários deles de uma vez: na Caça, "a horta é o placar"
deu consequência à fuga, encheu o cenário vazio e substituiu a tabela entre as ondas. O que costuma separar o amador do pronto:
- um estilo só (a mesma regra de contorno e paleta para todas as figuras; o mascote de verdade, nunca um boneco provisório);
- o alvo é a coisa mais contrastada da tela, e o fundo é o mais apagado;
- uma cena só, da largada ao fim: placar e resultado por cima dela, nunca um painel vazio;
- perder custa algo que se VÊ;
- no celular, alvos maiores que o dedo.

Prefira o que não mexe na regra em duas cópias nem nos recordes. O que mexer vai separado, para ele decidir.

## 4. Dois juízes às cegas

Copie as duas versões para pastas "A" e "B" com os mesmos nomes, **com a ordem trocada entre os juízes**, e não diga qual é a
nova. Peça notas, os 5 defeitos da vencedora e o que a perdedora faz melhor. Discordaram, ou a nova perdeu: ela não fica. Os
defeitos em que os dois concordam são consertados e refilmados.

## 5. Feche

A partida INTEIRA filmada uma vez, a suíte, a `auditoria-de-jogo`, e o relatório com antes e depois lado a lado. Juiz de IA mede
se a tela comunica e se é bem-acabada; **não mede se é divertido**. Diga sempre se alguém jogou com gente.
