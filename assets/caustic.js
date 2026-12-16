// A fluted loop with a half-twist. The mesh stays on the GPU; only the studio lights and pose move.
(() => {
  'use strict';
  const canvas = document.querySelector('.optic-object canvas');
  if (!canvas) return;
  const stage = canvas.parentElement;
  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  const vertex = `
    attribute vec3 pos, norm;
    attribute vec2 uv;
    uniform vec2 pose;
    uniform float aspect;
    varying vec3 N, P;
    varying vec2 V;
    mat2 spin(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
    vec3 turn(vec3 p) {
      p.xz = spin(-.19 + pose.y) * p.xz;
      p.yz = spin(.80 + pose.x) * p.yz;
      p.xy = spin(.57 + pose.y * .45) * p.xy;
      return p;
    }
    void main() {
      P = turn(pos); N = turn(norm); V = uv;
      float lens = 1.0 / (1.0 - .115 * P.z);
      float scale = .89 * min(1., aspect / 1.42);
      gl_Position = vec4(P.x * scale / aspect * lens, P.y * scale * lens, -P.z * .42, 1.);
    }`;
  const fragment = `
    precision mediump float;
    varying vec3 N, P;
    varying vec2 V;
    uniform float time, night;
    float band(float v, float w, float s) { return 1. - smoothstep(w, w + s, abs(v)); }
    vec3 studio(vec3 d, float t) {
      float a = atan(d.x, d.z), h = d.y;
      float sweep = .14*sin(t*.45), line = h + .25*sin(2.*a+.3) - sweep;
      vec3 sky = mix(vec3(.14,.21,.43),vec3(.73,.88,.98),smoothstep(-.75,.77,h));
      sky = mix(sky,vec3(.12,.20,.49), .85*band(line+.10,.15,.24));
      sky = mix(sky,vec3(.89,.78,.80), .8*band(line-.32,.14,.22));
      sky += vec3(.51,.48,.42)*band(line-.45,.038,.07);
      sky += vec3(.75,.91,1.)*band(line+.28,.012,.04);
      sky += vec3(.16,.39,.45)*band(sin(a*1.5+.8+t*.15),.07,.19);
      return sky;
    }
    void main() {
      vec3 n = normalize(N), eye = normalize(vec3(0.,0.,7.)-P);
      n = faceforward(n, -eye, n);
      vec3 r = reflect(-eye,n), tr = refract(-eye,n,.68);
      float f = pow(1.-max(0.,dot(n,eye)),2.35);
      vec3 reflection = studio(r,time);
      vec3 transmitted = studio(normalize(tr + .64*n.zxy + .23*P),-time*.67);
      float facet = .5+.5*cos(6.283*(V.y + .5*V.x) + .37*sin(6.283*V.x));
      float optical = 2.45*r.y + 1.15*r.x + 1.7*P.y + 5.2*facet + .34*sin(time*.61);
      vec3 film = .53+.47*cos(optical+vec3(.1,2.2,4.35));
      float filmZone = smoothstep(.07,.88,facet)*(.47+.53*f);
      vec3 glass = mix(vec3(.81,.88,.94),transmitted,.45) * (.76+.24*facet);
      glass = mix(glass,reflection,.37+.49*f);
      glass += (.62*film-.20)*filmZone;
      float bevel = band(r.y+.18*sin(2.5*r.x+time*.23)-.18,.012,.034);
      glass += vec3(.65,.63,.52)*bevel;
      vec3 midnight = mix(vec3(.050,.082,.18),glass*.56,smoothstep(.06,.84,facet)*.72+.18);
      midnight += film*(.15+.49*f)*filmZone + .49*reflection*f + vec3(.47,.62,.67)*bevel;
      vec3 c = mix(glass,midnight,night);
      float grain = fract(sin(dot(mod(gl_FragCoord.xy,113.),vec2(12.989,78.233)))*431.17)-.5;
      gl_FragColor = vec4(clamp(c+grain*.007,0.,1.),1.);
    }`;

  const tau = Math.PI * 2;
  const unit = a => { const k = Math.hypot(...a); return a.map(x => x / k); };
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const sub = (a,b) => a.map((x,i) => x-b[i]);
  const center = t => [1.17*Math.cos(t)+.095*Math.cos(2*t+.8), .78*Math.sin(t)+.11*Math.sin(2*t-.3), .29*Math.sin(2*t+.5)];
  function surface(t,s) {
    const o = center(t), tangent = unit(sub(center(t+.001),center(t-.001)));
    const radial = unit(cross(tangent,[0,0,1])), binormal = cross(radial,tangent);
    const twist = t*.5+.67+.30*Math.sin(t-.6), c=Math.cos(twist), d=Math.sin(twist);
    const cs=Math.cos(s), sn=Math.sin(s);
    const bevel = x => Math.sign(x)*Math.pow(Math.abs(x),.82);
    const a = (.245+.065*Math.sin(t+.8))*bevel(cs), b = .092*bevel(sn);
    return o.map((x,i) => x+radial[i]*(c*a-d*b)+binormal[i]*(d*a+c*b));
  }
  // At the half-twist seam the cross-section closes half a turn later.
  function mesh() {
    const data=[], indices=[], U=168, S=32;
    for(let i=0;i<=U;i++) for(let j=0;j<=S;j++) {
      const t=tau*i/U,s=tau*j/S,p=surface(t,s);
      const n=unit(cross(sub(surface(t+.001,s),surface(t-.001,s)),sub(surface(t,s+.001),surface(t,s-.001))));
      data.push(...p,...n,i/U,j/S);
      if(i<U && j<S) { const a=i*(S+1)+j,b=a+S+1; indices.push(a,b,a+1,a+1,b,b+1); }
    }
    return { data:new Float32Array(data), indices:new Uint16Array(indices) };
  }

  let draw, pending=0, elapsed=0, previous=0, resize=true;
  function init() {
    const program=gl.createProgram();
    if (!program) return;
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type); if (!shader) return;
      gl.shaderSource(shader,source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) { gl.deleteShader(shader); gl.deleteProgram(program); return; }
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
    gl.useProgram(program);
    const {data,indices}=mesh();
    for(const [target,array] of [[gl.ARRAY_BUFFER,data],[gl.ELEMENT_ARRAY_BUFFER,indices]]) {
      gl.bindBuffer(target,gl.createBuffer()); gl.bufferData(target,array,gl.STATIC_DRAW);
    }
    for(const [name,size,offset] of [['pos',3,0],['norm',3,12],['uv',2,24]]) {
      const id=gl.getAttribLocation(program,name); gl.enableVertexAttribArray(id); gl.vertexAttribPointer(id,size,gl.FLOAT,false,32,offset);
    }
    const loc=Object.fromEntries(['aspect','time','pose','night'].map(k=>[k,gl.getUniformLocation(program,k)]));
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0,0,0,0);
    draw=t=>{
      if(resize) {
        const {width:w,height:h}=stage.getBoundingClientRect();
        const ratio=Math.min(devicePixelRatio||1,1.5,Math.sqrt(1050000/Math.max(1,w*h)));
        canvas.width=Math.max(1,Math.round(w*ratio)); canvas.height=Math.max(1,Math.round(h*ratio));
        gl.viewport(0,0,canvas.width,canvas.height); resize=false;
      }
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(loc.aspect,canvas.width/canvas.height); gl.uniform1f(loc.night,root.dataset.theme==='dark'?1:0);
      gl.uniform1f(loc.time,t); gl.uniform2f(loc.pose,.105*Math.sin(t*.31),.135*Math.sin(t*.23+.6));
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0); stage.classList.add('is-live');
    };
    resize=true; wake();
  }
  function frame(now) {
    pending=0;
    if(!draw || document.hidden || stage.hidden) return;
    if (!previous || now-previous>=1000/24 || motion.matches) {
      if(previous && !motion.matches) elapsed+=(now-previous)*.001;
      previous=now; draw(elapsed);
    }
    if(!motion.matches) pending=requestAnimationFrame(frame);
  }
  function wake() {
    if(pending) cancelAnimationFrame(pending);
    previous=0; pending=0;
    if(!document.hidden && draw) pending=requestAnimationFrame(frame);
  }
  canvas.addEventListener('webglcontextlost', e=>{e.preventDefault();draw=null;stage.classList.remove('is-live');wake();});
  canvas.addEventListener('webglcontextrestored',init);
  new MutationObserver(wake).observe(root,{attributes:true,attributeFilter:['data-theme']});
  new MutationObserver(()=>{resize=true;wake();}).observe(stage,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('resize',()=>{resize=true;wake();});
  document.addEventListener('visibilitychange',wake); motion.addEventListener('change',wake);
  init();
})();
