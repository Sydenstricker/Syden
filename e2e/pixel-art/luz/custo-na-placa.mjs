// O CUSTO DA LUZ QUE ANDA NA PLACA DE VÍDEO (01/12/2026, pergunta dele: "qual o custo em performance disso?"). A mesma conta do
// vídeo (a luz que soma à noite, lendo o mapa de normais e o de luz) num shader WebGL2, como o passe da luz do quarto, numa
// cena de 1024 × 1024 (o tamanho do salão; o quarto tem 512): mede quanto tempo a placa leva por quadro com 1, 4 e 8 luzes,
// contra o mesmo passe sem luz nenhuma (só copiar a imagem). Abre o Chrome COM JANELA: sem janela ele não usa a placa.
//
//   node e2e/pixel-art/luz/custo-na-placa.mjs
import { abrirNavegador } from '../../ajuda.mjs';

const { browser } = await abrirNavegador({ comJanela: true, viewport: { width: 1100, height: 1100 } });
try {
  const p = await browser.newPage();
  await p.setContent('<canvas id="c" width="1024" height="1024"></canvas>');
  const r = await p.evaluate(async () => {
    const c = document.getElementById('c');
    const gl = c.getContext('webgl2');
    const placa = (() => {
      const e = gl.getExtension('WEBGL_debug_renderer_info');
      return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?';
    })();
    const S = 1024;
    const tex = (seed) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      const d = new Uint8Array(S * S * 4);
      for (let i = 0; i < d.length; i++) d[i] = (i * seed * 2654435761) >>> 24;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    };
    const texturas = [tex(3), tex(5), tex(7), tex(11)]; // a noite, a cor, as normais, a máscara
    const vs = `#version 300 es
      in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
    const fs = (luzes) => `#version 300 es
      precision highp float;
      uniform sampler2D noite, cor, normais, mascara;
      uniform vec3 luz[8]; uniform vec3 corDaLuz; uniform float alcance, forca;
      out vec4 o;
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        ivec2 q = ivec2(gl_FragCoord.xy);
        vec3 base = lin(texelFetch(noite, q, 0).rgb);
        ${luzes === 0 ? '' : `
        vec3 a = lin(texelFetch(cor, q, 0).rgb);
        vec3 n = normalize(texelFetch(normais, q, 0).rgb * 2. - 1.);
        float m = texelFetch(mascara, q, 0).r;
        for (int k = 0; k < ${luzes}; k++) {
          vec3 d = vec3(luz[k].xy - gl_FragCoord.xy, luz[k].z);
          float dist = length(d);
          float dif = max(0., dot(n, d / dist));
          float at = 1. / (1. + pow(dist / alcance, 2.));
          base += a * corDaLuz * forca * dif * at * m;
        }`}
        o = vec4(pow(base, vec3(1./2.2)), 1.);
      }`;
    const programa = (luzes) => {
      const pr = gl.createProgram();
      for (const [tipo, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs(luzes)]]) {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(pr, s);
      }
      gl.linkProgram(pr);
      return pr;
    };
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    // o tempo da placa de verdade (EXT_disjoint_timer_query), e não só o do JavaScript
    const tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const medir = async (luzes) => {
      const pr = programa(luzes);
      gl.useProgram(pr);
      const loc = gl.getAttribLocation(pr, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['noite', 'cor', 'normais', 'mascara'].forEach((nome, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, texturas[i]);
        gl.uniform1i(gl.getUniformLocation(pr, nome), i);
      });
      gl.uniform3f(gl.getUniformLocation(pr, 'corDaLuz'), 1, 0.72, 0.42);
      gl.uniform1f(gl.getUniformLocation(pr, 'alcance'), 62);
      gl.uniform1f(gl.getUniformLocation(pr, 'forca'), 1.6);
      const tempos = [];
      for (let f = 0; f < 120; f++) {
        const luz = new Float32Array(24);
        for (let k = 0; k < 8; k++) luz.set([512 + 300 * Math.cos(f / 20 + k), 512 + 200 * Math.sin(f / 20 + k), 36], k * 3);
        gl.uniform3fv(gl.getUniformLocation(pr, 'luz'), luz);
        const q = tq ? gl.createQuery() : null;
        if (q) gl.beginQuery(tq.TIME_ELAPSED_EXT, q);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (q) gl.endQuery(tq.TIME_ELAPSED_EXT);
        await new Promise((ok) => requestAnimationFrame(ok));
        if (q) {
          for (let i = 0; i < 50 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await new Promise((ok) => setTimeout(ok, 2));
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) tempos.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(q);
        }
      }
      tempos.sort((a, b) => a - b);
      return tempos.length ? tempos[tempos.length >> 1] : null;
    };
    const r = { placa, temRelogioDaPlaca: Boolean(tq) };
    for (const n of [0, 1, 4, 8]) r[`${n} luz(es)`] = await medir(n);
    return r;
  });
  console.log(JSON.stringify(r, null, 2));
} finally {
  await browser.close();
}
