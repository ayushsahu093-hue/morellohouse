export type TextureSource = ImageBitmap | HTMLImageElement | HTMLVideoElement;

const VERT_SRC = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUv;
out vec2 vUv;
void main(){
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o;
uniform sampler2D uA, uB; uniform float uMix, uExt, uDark;
vec4 key(vec3 c){ float d=c.g-max(c.r,c.b); float a=1.-smoothstep(.07,.24,d);
  c.g=min(c.g,(c.r*.62+c.b*.38)*1.02); return vec4(c,a); }
void main(){
  vec2 uv=vec2(vUv.x, max(vUv.y,0.));
  vec4 k=mix(key(texture(uA,uv).rgb), key(texture(uB,uv).rgb), uMix);
  float edge=smoothstep(0.,.012,vUv.x)*smoothstep(1.,.988,vUv.x)*smoothstep(1.,.95,vUv.y)
             *(uExt>0. ? 1. : smoothstep(0.,.04,vUv.y));
  vec3 c=k.rgb*vec3(1.05,.96,.92);
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.12);
  c*=mix(1.,.9,uDark);
  float al=k.a*edge;
  o=vec4(c*al,al);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type);
  if (!sh) throw new Error('Failed to create shader');
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'Shader compile error';
    gl.deleteShader(sh);
    throw new Error(log);
  }
  return sh;
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture();
  if (!tex) throw new Error('Failed to create texture');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export interface DrawParams {
  sourceA: TextureSource | null;
  sourceB: TextureSource | null;
  mix: number;
  forceUploadA?: boolean;
  forceUploadB?: boolean;
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  uExt: number;
  uDark: number;
  navH: number;
  viewW: number;
  viewH: number;
}

export class ChromaKeyRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private texA: WebGLTexture | null = null;
  private texB: WebGLTexture | null = null;
  private uA: WebGLUniformLocation | null = null;
  private uB: WebGLUniformLocation | null = null;
  private uMix: WebGLUniformLocation | null = null;
  private uExt: WebGLUniformLocation | null = null;
  private uDark: WebGLUniformLocation | null = null;
  private lastSrcA: TextureSource | null = null;
  private lastSrcB: TextureSource | null = null;
  private hasTexA = false;
  private hasTexB = false;
  private quadData = new Float32Array(16);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      premultipliedAlpha: true,
      alpha: true,
      antialias: false,
    });
    if (!gl) {
      return;
    }
    this.gl = gl;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    const prog = gl.createProgram();
    if (!prog) throw new Error('Failed to create WebGL2 program');
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'Program link error';
      gl.deleteProgram(prog);
      throw new Error(log);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    this.program = prog;

    this.uA = gl.getUniformLocation(prog, 'uA');
    this.uB = gl.getUniformLocation(prog, 'uB');
    this.uMix = gl.getUniformLocation(prog, 'uMix');
    this.uExt = gl.getUniformLocation(prog, 'uExt');
    this.uDark = gl.getUniformLocation(prog, 'uDark');

    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.quadData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
    gl.bindVertexArray(null);

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);

    this.texA = createTexture(gl);
    this.texB = createTexture(gl);

    gl.useProgram(prog);
    gl.uniform1i(this.uA, 0);
    gl.uniform1i(this.uB, 1);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
  }

  resize(viewW: number, viewH: number, dpr: number): void {
    const cw = Math.max(1, Math.round(viewW * dpr));
    const ch = Math.max(1, Math.round(viewH * dpr));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    if (this.gl) {
      this.gl.viewport(0, 0, cw, ch);
    }
  }

  private uploadTexture(
    unit: number,
    tex: WebGLTexture,
    src: TextureSource,
    isA: boolean,
    force: boolean
  ): boolean {
    const gl = this.gl!;
    const last = isA ? this.lastSrcA : this.lastSrcB;
    const has = isA ? this.hasTexA : this.hasTexB;
    if (!force && has && last === src) {
      return true;
    }
    // Verify source has valid dimensions before uploading
    if (src instanceof HTMLImageElement && (!src.complete || src.naturalWidth === 0)) {
      return has;
    }
    if (src instanceof HTMLVideoElement && (src.readyState < 2 || src.videoWidth === 0)) {
      return has;
    }
    if (typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap && src.width === 0) {
      return has;
    }
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      if (isA) {
        this.lastSrcA = src;
        this.hasTexA = true;
      } else {
        this.lastSrcB = src;
        this.hasTexB = true;
      }
      return true;
    } catch {
      return has;
    }
  }

  draw(params: DrawParams): void {
    const gl = this.gl;
    if (!gl || !this.program || !this.vao || !this.vbo || !this.texA || !this.texB) {
      return;
    }

    gl.clear(gl.COLOR_BUFFER_BIT);

    const { sourceA, sourceB, mix, forceUploadA, forceUploadB, fx, fy, fw, fh, uExt, uDark, navH, viewW, viewH } =
      params;

    if (!sourceA) {
      return;
    }

    const okA = this.uploadTexture(gl.TEXTURE0, this.texA, sourceA, true, Boolean(forceUploadA));
    const effectiveB = sourceB || sourceA;
    const okB = this.uploadTexture(gl.TEXTURE1, this.texB, effectiveB, false, Boolean(forceUploadB));
    if (!okA || !okB) {
      return;
    }

    const qLeft = fx;
    const qRight = fx + fw;
    const qTop = uExt > 0 ? navH : fy;
    const qBot = fy + fh;

    const x0 = (qLeft / viewW) * 2 - 1;
    const x1 = (qRight / viewW) * 2 - 1;
    const yTop = 1 - (qTop / viewH) * 2;
    const yBot = 1 - (qBot / viewH) * 2;
    const uvTop = -uExt;

    // TRIANGLE_STRIP: top-left, bottom-left, top-right, bottom-right
    const d = this.quadData;
    d[0] = x0;
    d[1] = yTop;
    d[2] = 0;
    d[3] = uvTop;

    d[4] = x0;
    d[5] = yBot;
    d[6] = 0;
    d[7] = 1;

    d[8] = x1;
    d[9] = yTop;
    d[10] = 1;
    d[11] = uvTop;

    d[12] = x1;
    d[13] = yBot;
    d[14] = 1;
    d[15] = 1;

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texB);

    gl.uniform1f(this.uMix, sourceB ? mix : 0);
    gl.uniform1f(this.uExt, uExt);
    gl.uniform1f(this.uDark, uDark);

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, d);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
