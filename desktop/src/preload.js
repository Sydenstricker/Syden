// Ponte mínima entre o site (carregado na janela) e o app de desktop. O site funciona igual sem ela,
// no navegador; com ela, ganha as teclas de atalho globais e consegue trazer a janela para frente.
const { contextBridge, ipcRenderer } = require('electron');

// O nome da janela escolhida no seletor. Fica guardado aqui, e não entregue por evento, porque quem
// precisa dele (o site) só vai perguntar depois que a transmissão começar — e aí o evento já passou.
let ultimaTelaEscolhida = null;
// A caixinha "compartilhar áudio" do seletor, na mesma escolha. null = app antigo, que não contava.
let ultimoSomEscolhido = null;
// O executável dono da janela escolhida ("dota2.exe"), para o gênero do jogo. null = tela inteira ou app antigo.
let ultimoProgramaEscolhido = null;
// O último aviso de 'app:a-vista' (ver aoMudarAVista).
let ultimoAVista = true;
let ultimoMotivo = null;
ipcRenderer.on('app:a-vista', (_event, aVista, motivo) => {
  ultimoAVista = Boolean(aVista);
  ultimoMotivo = motivo ?? null;
});

ipcRenderer.on('tela:escolhida', (_event, escolha) => {
  // Versões antigas do processo principal mandavam só o nome; este preload vai junto com ele, mas o
  // formato velho não custa nada aceitar.
  if (typeof escolha === 'string' || escolha === null) {
    ultimaTelaEscolhida = escolha;
    ultimoSomEscolhido = null;
    ultimoProgramaEscolhido = null;
    return;
  }
  ultimaTelaEscolhida = escolha.nome ?? null;
  ultimoSomEscolhido = typeof escolha.som === 'boolean' ? escolha.som : null;
  ultimoProgramaEscolhido = typeof escolha.programa === 'string' ? escolha.programa : null;
});

contextBridge.exposeInMainWorld('sydenDesktop', {
  /**
   * O título da janela escolhida da última vez no seletor de tela ("League of Legends").
   *
   * O navegador não entrega isso de jeito nenhum: o rótulo da faixa de vídeo é um código interno, de
   * propósito, para uma página não descobrir que programas você tem abertos. Dentro do app a escolha
   * passa pelo nosso seletor, então o título é sabido — e é só aqui que ele pode vir.
   */
  telaEscolhida: () => ultimaTelaEscolhida,
  /**
   * Se a caixinha "compartilhar áudio" ficou marcada no seletor.
   *
   * Com o módulo de som, o som da transmissão não vem do seletor: o site liga a captura por fora
   * (screenAudio, abaixo). Sem esta resposta o site ligava SEMPRE, e desmarcar a caixinha não tirava
   * o som — que era justamente a saída para não levar as vozes do Discord junto.
   */
  somEscolhido: () => ultimoSomEscolhido,
  /**
   * O programa dono da janela escolhida no seletor ("dota2.exe"), ou null. O site só o usa para achar o GÊNERO do jogo
   * (a TV do salão mostra o nosso desenho dele); o nome do programa não é mandado a ninguém.
   */
  programaEscolhido: () => ultimoProgramaEscolhido,
  /**
   * O que o menu do Syden pediu ("tela inteira" ou "uma janela"), para o seletor abrir nessa aba.
   * Síncrono de propósito: tem de chegar ao processo principal ANTES do pedido de captura.
   */
  prepararSeletor: (tipo) => ipcRenderer.sendSync('tela:tipo', tipo),
  /**
   * O Modo LAN com emuladores (desktop/src/comando-lan.js, que explica as proteções): armar na última janela escolhida no
   * seletor, mandar as teclas que o amigo segura, desarmar, e saber quando a tecla de emergência ou a janela desarmou.
   */
  lan: {
    disponivel: () => ipcRenderer.invoke('lan:comando-disponivel'),
    armar: (aviso) => ipcRenderer.invoke('lan:armar', { aviso: String(aviso ?? '') }),
    teclas: (lista) => ipcRenderer.send('lan:teclas', Array.isArray(lista) ? lista.slice(0, 32).map(String) : []),
    desarmar: () => ipcRenderer.invoke('lan:desarmar'),
    aoDesarmar: (fn) => {
      const ouvinte = (_e, motivo) => fn(String(motivo));
      ipcRenderer.on('lan:desarmado', ouvinte);
      return () => ipcRenderer.removeListener('lan:desarmado', ouvinte);
    },
  },
  /**
   * Os idiomas preferidos do sistema, em ordem — a mesma coisa que `navigator.languages` no navegador.
   *
   * POR QUE ISTO PRECISOU EXISTIR. No navegador, `navigator.languages` é uma lista ordenada com a
   * preferência inteira da pessoa: ["ja","en-US","en","pt"]. Dentro do Electron ela vem com UM item só
   * — medido: ["pt-BR"]. Então a cadeia de reserva desaparece: alguém com o Windows em japonês que
   * tivesse inglês como segunda escolha acharia inglês no navegador e cairia no português dentro do app,
   * porque o Syden não teria como saber da segunda escolha. Com 74 idiomas na lista, isso ia aparecer.
   *
   * `app.getPreferredSystemLanguages()` é o que devolve a lista de verdade do sistema operacional.
   */
  idiomasDoSistema: () => ipcRenderer.sendSync('app:idiomas'),
  /**
   * Abre um endereço no navegador do sistema. Usado pela entrada social: o Google recusa OAuth dentro
   * de navegador embutido, então essa parte tem de acontecer num navegador de verdade.
   */
  abrirFora: (url) => ipcRenderer.send('app:abrir-fora', url),
  /**
   * Avisa quando a pessoa volta do Google pelo endereço syden://.
   *
   * Devolve a função de parar de escutar. Sem ela, cada vez que a tela de entrada fosse montada de
   * novo sobraria um ouvinte, e uma volta seria processada várias vezes — gastando um comprovante que
   * só serve uma vez.
   */
  aoVoltarDaEntrada: (callback) => {
    const ouvinte = (_evento, url) => callback(url);
    ipcRenderer.on('entrada:voltou', ouvinte);
    // AS CHAVES SÃO OBRIGATÓRIAS. Sem elas a seta devolveria o que removeListener devolve — o próprio
    // ipcRenderer —, e tudo o que atravessa a ponte precisa ser copiável. O erro não aparece aqui:
    // aparece do outro lado, como "An object could not be cloned", longe da causa.
    return () => {
      ipcRenderer.removeListener('entrada:voltou', ouvinte);
    };
  },
  /**
   * Avisa quando o Syden sai da vista (minimizado, na bandeja, ou coberto por um jogo em tela cheia) e quando volta.
   * Devolve a função de parar de escutar (com as chaves: ver aoVoltarDaEntrada). Ver src/a-vista.js.
   */
  aoMudarAVista: (callback) => {
    // o segundo argumento é POR QUE saiu da vista ({ motivo, exe }), para o diário de saúde (15/11/2026)
    const ouvinte = (_evento, aVista, motivo) => callback(Boolean(aVista), motivo ?? null);
    ipcRenderer.on('app:a-vista', ouvinte);
    if (!ultimoAVista) callback(false, ultimoMotivo); // quem se inscreve depois do aviso recebe o estado de agora
    return () => {
      ipcRenderer.removeListener('app:a-vista', ouvinte);
    };
  },
  /** Traz a janela para frente (ex.: ao clicar numa notificação). */
  /** A versão do app ("0.1.11"), para a barra de título. Lida uma vez, na hora. */
  versao: (() => {
    try {
      return String(ipcRenderer.sendSync('app:versao') || '');
    } catch {
      return '';
    }
  })(),
  /**
   * Quanto o Syden gasta do computador, medido em 2 s: núcleos por grupo de processo (página, placa, ruído…), a fração
   * da máquina, a memória e o monitor da janela. Só nos apps a partir da 0.1.14; para o retrato da transmissão.
   */
  uso: () => ipcRenderer.invoke('app:uso'),
  focus: () => ipcRenderer.send('app:focus'),
  /** Pisca (true) ou para de piscar (false) o ícone na barra de tarefas, sem trazer a janela — ex.: alguém ligando. */
  piscar: (ligado) => ipcRenderer.send('app:piscar', Boolean(ligado)),
  /** Põe o número de avisos sobre o ícone na barra de tarefas. selo = PNG pronto (data URL), ou null. */
  setBadge: (quantas, selo) => ipcRenderer.send('app:badge', { quantas, selo }),
  /** Pinta a barra de título (que é do Windows, não do site) com as cores do tema escolhido. */
  setTitleBarTheme: (cores) => ipcRenderer.send('app:title-bar', cores),
  /**
   * A faixa de idade que o Windows informa (13-15, 16-17, 18+…) e se a Microsoft a VERIFICOU. Nunca a data. O site a
   * manda ao Syden só quando verificada (ver web/src/idadeDoWindows.ts).
   */
  faixaDeIdade: () => ipcRenderer.invoke('idade:faixa'),
  /**
   * Som da transmissão sem a própria chamada dentro (só no Windows, com o módulo nativo instalado).
   * start() responde { ok, source }; onChunk entrega pedaços de som (Float32, dois canais, 48 kHz).
   */
  screenAudio: {
    available: () => ipcRenderer.invoke('screen-audio:available'),
    // { porta: true }: os pedaços vão por uma MessagePort direto ao tocador (chega como 'syden-screen-audio-porta',
    // abaixo), e não por onChunk. A resposta diz { porta: true } quando foi assim.
    start: (opcoes) => ipcRenderer.invoke('screen-audio:start', opcoes),
    stop: () => ipcRenderer.send('screen-audio:stop'),
    onChunk: (callback) => {
      const handler = (_event, pcm) => callback(pcm);
      ipcRenderer.on('screen-audio:chunk', handler);
      return () => ipcRenderer.off('screen-audio:chunk', handler);
    },
    /** O que aconteceu com a captura no meio da transmissão (morreu, religou, desistiu), para o diário de saúde. */
    onAviso: (callback) => {
      const handler = (_event, motivo) => callback(String(motivo));
      ipcRenderer.on('screen-audio:aviso', handler);
      return () => ipcRenderer.off('screen-audio:aviso', handler);
    },
  },
  /**
   * Supressão de ruído nativa (DPDFNet), num processo à parte — ver desktop/src/ruido/index.js.
   *
   * abrir() não devolve a porta: uma MessagePort não atravessa a contextBridge. Ela chega à página por
   * window.postMessage, com a mensagem 'syden-ruido-porta' — o caminho que o Electron indica para
   * entregar uma porta do preload ao site. A porta só aceita som; não abre nada além disso.
   */
  ruido: {
    disponivel: () => ipcRenderer.invoke('ruido:disponivel'),
    abrir: () => ipcRenderer.send('ruido:abrir'),
  },
  /**
   * O recorte de fundo das figurinhas (o BiRefNet, nativo, num processo à parte) — ver desktop/src/recorte/index.js.
   * O modelo vem dentro do app; a imagem não sai do computador.
   */
  recorte: {
    disponivel: () => ipcRenderer.invoke('recorte:disponivel'),
    preparar: () => ipcRenderer.invoke('recorte:preparar'),
    /** pixels: Uint8Array RGBA de 512 × 512. Devolve a máscara, um Uint8Array de 512 × 512. */
    recortar: (pixels) => ipcRenderer.invoke('recorte:recortar', pixels),
  },
  /**
   * O fundo da câmera (o PP-HumanSeg, nativo, num processo à parte) — ver desktop/src/fundo-camera/index.js. Como no ruído,
   * a porta chega à página por window.postMessage ('syden-fundo-camera-porta'); ela só aceita quadros de 192 × 192 e devolve
   * máscaras. A imagem da câmera não sai do computador.
   */
  fundoCamera: {
    disponivel: () => ipcRenderer.invoke('fundo-camera:disponivel'),
    abrir: () => ipcRenderer.send('fundo-camera:abrir'),
  },
  /** Recebe 'mute' ou 'deafen' quando a tecla de atalho global é pressionada; devolve a função que desliga. */
  onShortcut: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('app:shortcut', handler);
    return () => ipcRenderer.off('app:shortcut', handler);
  },
});

// A porta da supressão de ruído chega aqui e segue para a página (ver `ruido` acima). Só para a própria
// janela, na mesma origem: nenhum quadro de fora a recebe.
ipcRenderer.on('ruido:porta', (event) => {
  window.postMessage('syden-ruido-porta', window.location.origin, event.ports);
});
// A do fundo da câmera, do mesmo jeito (ver fundoCamera acima).
ipcRenderer.on('fundo-camera:porta', (event) => {
  window.postMessage('syden-fundo-camera-porta', window.location.origin, event.ports);
});
// A do som da transmissão, do mesmo jeito (ver screenAudio.start).
ipcRenderer.on('screen-audio:porta', (event) => {
  window.postMessage('syden-screen-audio-porta', window.location.origin, event.ports);
});
