// Original procedural renderer. No textures, footage, or third-party scene code.
const vertex = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`
const fragment = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 color;
uniform vec2 uResolution;
uniform vec2 uFocus;
uniform float uTime;
uniform float uMotion;
uniform float uParticles;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float cloud(vec2 p) {
  float n=0.0, a=.55;
  for(int i=0;i<4;i++) { n+=a*noise(p); p=mat2(.8,-.6,.6,.8)*p*2.05+3.7; a*=.48; }
  return n;
}
void main() {
  float t=uTime, mt=t*mix(.12,1.0,uMotion);
  float ratio=uResolution.x/uResolution.y;
  vec2 p=(vUv-uFocus)*vec2(ratio,1.0);
  float push=1.0+.16*smoothstep(.3,4.2,t)+.20*smoothstep(4.4,7.6,t);
  p/=mix(1.0,push,uMotion);
  p+=vec2(sin(mt*.41)*.018,cos(mt*.33)*.014)*uMotion;
  float r=length(p), theta=atan(p.y,p.x);
  vec2 flow=vec2(mt*.065,-mt*.045);
  float n=cloud(p*3.4+flow+vec2(sin(p.y*3.0+mt*.4)*.27,cos(p.x*3.0-mt*.3)*.22));
  float wisps=cloud(p*5.0-flow*.7+n*.8);
  float gather=smoothstep(.0,2.5,t);
  float red=(n*.56+wisps*.30)*exp(-r*.92)*(.48+.7*gather);
  vec3 c=vec3(.025,.016,.031)+vec3(.36,.025,.09)*red;
  c+=vec3(.18,.018,.049)*pow(max(0.0,wisps-.30),1.7)*gather;
  float aura=exp(-r*r*7.0)*(.13+.20*smoothstep(2.0,4.2,t));
  c+=vec3(.60,.045,.11)*aura;
  float channel=abs(p.y-sin(p.x*6.0-mt*.8)*.06);
  c+=vec3(.42,.032,.095)*exp(-channel*32.0)*exp(-abs(p.x)*2.5)*smoothstep(1.0,3.8,t)*.11;
  float spiral=pow(max(0.0,cos(theta*3.0-r*12.0+mt*.9)),12.0);
  c+=vec3(.34,.035,.065)*spiral*exp(-r*5.0)*smoothstep(1.3,3.0,t)*.10;
  float age=max(0.0,t-4.35), burst=smoothstep(4.35,4.55,t);
  float wave=exp(-abs(r-age*.50)*70.0)*exp(-age*1.5)*burst;
  c+=vec3(.78,.17,.20)*wave*mix(.08,.55,uMotion);
  c+=vec3(.26,.035,.06)*exp(-r*r*4.0)*sin(min(age,1.0)*3.14159)*burst;
  for(int i=0;i<24;i++) {
    if(float(i)>=uParticles) break;
    float seed=float(i)+1.0, h=hash(vec2(seed,7.3));
    vec2 q=vec2((h-.5)*ratio*1.4,fract(h+mt*(.025+h*.035))-.55);
    q.x+=sin(mt*.6+seed*2.4)*.028;
    float d=length((vUv-uFocus)*vec2(ratio,1.0)-q);
    c+=vec3(.9,.22,.26)*(.000006/(d*d+.00008))*(.3+.7*h)*gather;
  }
  float veil=smoothstep(6.4,8.5,t)*.28;
  c*=1.0-veil;
  c*=.68+.32*(1.0-smoothstep(.25,1.0,length(vUv-.5)));
  color=vec4(c,1.0);
}`

export function createScarletRenderer(canvas,{embedded=false}={}) {
  let gl = canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'})
  let program, uniforms, context, cloudSprite
  if (gl) {
    const compile = (type,source) => {
      const shader=gl.createShader(type)
      gl.shaderSource(shader,source); gl.compileShader(shader)
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
      return shader
    }
    try {
      program=gl.createProgram()
      const vs=compile(gl.VERTEX_SHADER,vertex), fs=compile(gl.FRAGMENT_SHADER,fragment)
      gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program)
      gl.deleteShader(vs);gl.deleteShader(fs)
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
      uniforms=Object.fromEntries(['uResolution','uFocus','uTime','uMotion','uParticles'].map(name=>[name,gl.getUniformLocation(program,name)]))
    } catch (error) {
      gl.deleteProgram(program)
      // A context cannot switch type; use a separate canvas for the fallback.
      const replacement=document.createElement('canvas')
      replacement.className=canvas.className
      canvas.replaceWith(replacement)
      canvas=replacement;gl=null
    }
  }
  if (!gl) {
    context=canvas.getContext('2d',{alpha:false})
    cloudSprite=document.createElement('canvas');cloudSprite.width=cloudSprite.height=192
    const brush=cloudSprite.getContext('2d'), gradient=brush.createRadialGradient(96,96,0,96,96,96)
    gradient.addColorStop(0,'rgba(151,22,58,.60)');gradient.addColorStop(.48,'rgba(110,14,44,.26)');gradient.addColorStop(1,'rgba(60,5,25,0)')
    brush.fillStyle=gradient;brush.fillRect(0,0,192,192)
  }
  let width=1,height=1,focus=[.5,.5],quality=1,intervals=[]
  function resize(w,h) {
    width=w;height=h
    const budget=embedded ? 160000 : gl ? (w<700 ? 240000 : 520000) : 350000
    const maxHeight=embedded ? 360 : w<700 ? 480 : 540
    const scale=Math.min(devicePixelRatio||1,maxHeight/h,Math.sqrt(budget/(w*h)))*quality
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale))
    canvas.style.width=w+'px';canvas.style.height=h+'px'
    if (gl) gl.viewport(0,0,canvas.width,canvas.height)
  }
  function draw(time,reduced=false) {
    if (gl) {
      gl.useProgram(program)
      gl.uniform2f(uniforms.uResolution,canvas.width,canvas.height)
      gl.uniform2f(uniforms.uFocus,focus[0],1-focus[1])
      gl.uniform1f(uniforms.uTime,time)
      gl.uniform1f(uniforms.uMotion,reduced ? 0 : 1)
      gl.uniform1f(uniforms.uParticles,reduced ? 0 : width<700 ? 10 : 20)
      gl.drawArrays(gl.TRIANGLES,0,3)
    } else {
      const w=canvas.width,h=canvas.height,t=time*(reduced ? .12 : 1)
      context.fillStyle='#090710';context.fillRect(0,0,w,h)
      for(let i=0;i<9;i++) {
        const size=Math.max(w,h)*(.62+i%3*.12),x=(.5+Math.sin(i*2.1+t*.2)*.40)*w,y=(.5+Math.cos(i*1.7-t*.16)*.32)*h
        context.globalAlpha=.5+Math.sin(t*.3+i)*.18
        context.drawImage(cloudSprite,x-size/2,y-size/2,size,size)
      }
      context.globalAlpha=1
      if(time>4.35 && !reduced) {
        const age=time-4.35
        context.beginPath();context.arc(focus[0]*w,focus[1]*h,age*h*.5,0,Math.PI*2)
        context.strokeStyle=`rgba(255,113,139,${Math.exp(-age*1.5)*.6})`;context.lineWidth=2;context.stroke()
      }
    }
  }
  return {
    canvas, mode:gl ? 'webgl2' : 'canvas2d', resize, draw,
    focus(x,y) { focus=[x/width,y/height] },
    sample(interval) {
      if(interval<=0 || interval>1000) return
      intervals.push(interval)
      if(intervals.length>=18) {
        if(intervals.reduce((a,b)=>a+b,0)/intervals.length>26 && quality>.55) {quality=Math.max(.55,quality*.82);resize(width,height)}
        intervals=[]
      }
    },
    dispose() {if(gl) gl.deleteProgram(program)}
  }
}
