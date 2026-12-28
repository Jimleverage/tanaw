'use strict';
const $=s=>document.querySelector(s), root=document.documentElement;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const COUNT=ANIMALS.length, RAD=Math.PI/180;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const mk=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
const cell=i=>`${(i%8)*100/7}% ${Math.floor(i/8)*100/3}%`;            // where photo i sits on the shared sheet
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const low=s=>s.charAt(0).toLowerCase()+s.slice(1);
const say=a=>/^(African|American|Arctic|Atlantic|Bengal|Bornean|Sumatran|Camargue|Philippine)/.test(a.n)?a.n:low(a.n);

/* ---------- sun, time and light ---------- */
const dir=(la,lo)=>[Math.cos(la*RAD)*Math.sin(lo*RAD),Math.sin(la*RAD),Math.cos(la*RAD)*Math.cos(lo*RAD)];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function sunAt(ms){
  const n=ms/864e5-10957.5, L=280.46+.9856474*n, g=(357.528+.9856003*n)*RAD;
  const l=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*RAD, e=23.439*RAD;
  const lon=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l))/RAD-(280.46062+360.98564737*n);
  return dir(Math.asin(Math.sin(e)*Math.sin(l))/RAD,((lon%360)+540)%360-180);
}
let sun=sunAt(Date.now());
const height=a=>Math.asin(dot(dir(...a.ll),sun))/RAD;                 // sun height in degrees
const clock=a=>new Date().toLocaleTimeString('en-US',{timeZone:a.tz,hour:'numeric',minute:'2-digit'}).toLowerCase();
function rightNow(a){
  const h=height(a), k=h>10?0:h>-7?1:2;
  return {time:clock(a),light:['in daylight','with the sun low','in the dark'][k],does:a.off&&!a.m.includes(new Date().getMonth()+1)?a.off:a.now[k]};
}

/* ---------- places: nudge photos apart so none covers another ---------- */
const small=innerWidth<700, CARDW=small?.165:.135, PIC=CARDW*1696/2528, CAP=small?0:CARDW*44/256, CARDH=PIC+CAP;   // photo, and the strip with the country under it
const card=ANIMALS.map((a,i)=>({i,la:clamp(a.ll[0],-60,74),lo:a.ll[1],hov:0,vis:1,k:1,rad:1.12}));
(function(){
  const home=card.map(c=>[c.la,c.lo]), W=small?20.5:17.6, H=small?14.6:14.9;
  for(let n=0;n<400;n++){
    for(let i=0;i<COUNT;i++)for(let j=i+1;j<COUNT;j++){
      const a=card[i],b=card[j],s=Math.cos((a.la+b.la)/2*RAD);
      const dx=((a.lo-b.lo+540)%360-180)*s, dy=a.la-b.la, ox=W-Math.abs(dx), oy=H-Math.abs(dy);
      if(ox<=0||oy<=0)continue;
      if(ox<oy*1.25){const p=ox*.26*(dx<0?-1:1)/s;a.lo+=p;b.lo-=p}else{const p=oy*.26*(dy<0?-1:1);a.la+=p;b.la-=p}
    }
    if(n<340)card.forEach((c,i)=>{c.la+=(home[i][0]-c.la)*.03;c.lo+=(home[i][1]-c.lo)*.03;c.la=clamp(c.la,-56,76)});
  }
  card.forEach(c=>{const la=c.la*RAD,lo=c.lo*RAD;c.c=dir(c.la,c.lo);c.e=[Math.cos(lo),0,-Math.sin(lo)];c.n=[-Math.sin(la)*Math.sin(lo),Math.cos(la),-Math.sin(la)*Math.cos(lo)]});
})();

/* ---------- the globe ---------- */
const globe=$('#globe'), cv=$('#gl'), tip=$('#tip'), hint=$('#hint');
const D=4.2, SPAN=1.5, F=Math.sqrt(D*D-1)/SPAN;                       // the canvas is 3 radii wide
const cam={la:13,lo:119,tla:null,tlo:null,v:0,w:0};
const FINE={round:1,sharp:4}, ATLAS=innerWidth<1000?'a/atlas-m.webp':'a/atlas.webp';
let S=600, gl=null, G={}, R=[1,0,0,0,1,0,0,0,1], picks=[], open=-1, hot=-1, focusCard=-1, drag=null, idle=!calm, idleFor=-3, seen=true, raf=0, last=0, ready=0, grow=0;

const VS=`#version 300 es
in vec2 q;out vec2 v;void main(){v=q;gl_Position=vec4(q,0.,1.);}`;
const FS=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform float f,D,px,map,drift;uniform mat3 M;uniform vec3 sun;uniform sampler2D day,lights,clouds,relief;
void main(){
  vec3 d=normalize(vec3(v/f,-1.));float b=-D*d.z,h=b*b-D*D+1.;float q=sqrt(max(D*D-b*b,0.));
  vec3 e=vec3(0.,0.,D),p=e+d*(b-sqrt(max(h,0.))),n=M*p;
  vec2 uv=vec2(atan(n.x,n.z)/6.2831853+.5,.5-asin(clamp(n.y,-1.,1.))/3.14159265),dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec3 m=M*normalize(e+d*b);float lit=dot(m,sun),g=exp(-max(q-1.,0.)*21.)*(.14+.86*smoothstep(-.3,.5,lit))*.62;            // thin air around the Earth
  vec4 air=vec4(mix(vec3(.2,.34,.6),vec3(.45,.68,.96),smoothstep(-.1,.6,lit))*g,g*.35);
  if(h<0.){o=air;gl_FragDepth=1.;return;}
  vec3 c=textureGrad(day,uv,dx,dy).rgb;float li=textureGrad(lights,uv,dx,dy).r,cl=textureGrad(clouds,uv+vec2(drift,0.),dx,dy).r;
  float r0=textureGrad(relief,uv,dx,dy).r,rx=textureGrad(relief,uv+vec2(.0006,0.),dx,dy).r,ry=textureGrad(relief,uv-vec2(0.,.0011),dx,dy).r;
  vec3 E=normalize(vec3(n.z,0.,-n.x)+1e-5),N=cross(n,E),k=normalize(n-(E*(rx-r0)+N*(ry-r0))*2.6);
  float sea=smoothstep(.06,.2,c.b-c.r);
  c=mix(c*1.16,c*vec3(.55,1.,.84),sea);                                                             // deeper sea
  float s=dot(n,sun),t=max(map,smoothstep(-.13,.24,s)),l=mix(max(dot(k,sun),0.),max(dot(k,normalize(M*vec3(-.4,.5,.8))),0.),map);
  vec3 a=c*(.42+.82*l),w=c*mix(vec3(.27,.33,.46),vec3(.3,.34,.42),sea)*(.7+.55*dot(k,normalize(M*vec3(-.5,.5,.7))));            // sunlit side, moonlit side
  float cloud=smoothstep(.18,.95,cl)*.62*(1.-map);
  a=mix(a,vec3(.93,.96,1.)*(.4+.68*max(s,0.)),cloud);w=mix(w,vec3(.075,.1,.16),cloud*.7);
  w+=vec3(1.,.72,.4)*pow(li,1.35)*1.9*(1.-cloud*.6);
  a+=vec3(1.,.9,.72)*pow(max(dot(reflect(d,p),transpose(M)*sun),0.),42.)*.5*sea*(1.-cloud);          // the sun on the water
  c=mix(w,a,t);c+=vec3(.3,.12,.02)*c*smoothstep(.16,.0,abs(s-.04))*2.*(1.-map);                        // warm line where day meets night
  float rim=1.-dot(p,-d);c+=vec3(.3,.52,.86)*pow(rim,3.6)*(.12+.55*max(map*.6,smoothstep(-.2,.5,s)));
  float al=1.-smoothstep(1.-px*1.5,1.,q);o=vec4(c*al,al)+air*(1.-al);gl_FragDepth=(D-p.z)/(2.*D);
}`;
const VC=`#version 300 es
in vec2 q;in vec4 pos;in vec4 cel;in vec4 mod;out vec2 v;out vec2 uv;out vec3 k;flat out vec2 hw;
uniform float f,D,shade,cap;uniform mat3 R;
void main(){
  float a=pos.x,l=pos.y;vec3 c=vec3(cos(a)*sin(l),sin(a),cos(a)*cos(l)),e=vec3(cos(l),0.,-sin(l)),n=vec3(-sin(a)*sin(l),cos(a),-sin(a)*cos(l));
  vec2 z=mod.xy*(shade>0.?1.16:1.);vec3 w=normalize(c+e*q.x*z.x+n*(q.y*z.y-shade*.022))*(shade>0.?1.004:pos.z);
  vec3 p=R*w;if(shade<=0.)p=mix(p,R*c*pos.z+vec3(q.x*z.x,q.y*z.y,0.)*pos.z,.42);v=q;hw=mod.xy;k=vec3(mod.z,mod.w,smoothstep(.34,.62,(R*c).z));uv=cel.xy*vec2(8.,4.);
  gl_Position=vec4(f*p.x,f*p.y,((D-p.z)/D-1.)*(D-p.z),D-p.z);
}`;
const FC=`#version 300 es
precision highp float;in vec2 v;in vec2 uv;in vec3 k;flat in vec2 hw;out vec4 o;uniform sampler2D sheet,names;uniform float shade,line,cap;
void main(){
  if(shade>0.){vec2 a=smoothstep(vec2(1.),vec2(.72),abs(v));o=vec4(0.,0.,0.,a.x*a.y*.7*k.z);return;}
  vec2 t=v*.5+.5;float y=(1.-t.y)/(1.-cap);                                                            // y runs 0 to 1 down the photo, then into the strip
  vec3 c=texture(sheet,(uv+vec2(t.x,min(y,1.))*.988+.006)/vec2(8.,4.)).rgb*k.x;
  float ink=texture(names,(uv+vec2(t.x,cap>0.?clamp((y-1.)*(1.-cap)/cap,0.,1.):0.))/vec2(8.,4.)).a;
  vec3 paper=k.y>.5?vec3(1.,.77,.42):vec3(.055,.085,.15),pen=k.y>.5?vec3(.04,.065,.12):vec3(.93,.95,.97);
  c=mix(c,mix(paper,pen,ink),smoothstep(1.,1.012,y));
  vec2 e=(1.-abs(v))*hw;if(k.y>.5&&min(e.x,e.y)<line)c=vec3(1.,.77,.42);
  if(!gl_FrontFacing)c*=.3;o=vec4(c,1.);
}`;
const VL=`#version 300 es
in vec3 w;in vec2 s;out vec2 k;uniform float f,D,dpr;uniform mat3 R;
void main(){vec3 p=R*w;k=s;gl_PointSize=max(1.,s.x*dpr);gl_Position=vec4(f*p.x,f*p.y,((D-p.z)/D-1.)*(D-p.z),D-p.z);}`;
const FL=`#version 300 es
precision highp float;in vec2 k;out vec4 o;uniform float pt;uniform vec4 ink;
void main(){float a=1.;if(pt>.5){float r=length(gl_PointCoord-.5);a=1.-smoothstep(.4,.5,r);}
  vec4 c=k.y>.5?vec4(1.,.77,.42,1.):ink;a*=c.a;o=vec4(c.rgb*a,a);}`;
const SF=`#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform vec2 mid,k;uniform mat3 M;uniform float turn;uniform sampler2D haze;
void main(){vec3 d=M*normalize(vec3((v-mid)*k,-1.));float ra=atan(d.x,d.z)+turn;vec3 c=textureLod(haze,vec2(.5-ra/6.2831853,.5-asin(clamp(d.y,-1.,1.))/3.14159265),0.).rgb;
  float r=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5);o=vec4(vec3(.027,.043,.08)+max(c-.04,0.)*vec3(.4,.52,.8)*.8+(r-.5)/200.,1.);}`;
const SV=`#version 300 es
in vec4 s;out vec4 c;uniform vec2 mid,k;uniform mat3 R;uniform float turn,dpr;
void main(){float a=s.x-turn,l=s.y;vec3 p=R*vec3(cos(l)*sin(a),sin(l),cos(l)*cos(a));float b=clamp((6.4-s.z)/6.,0.,1.1);
  gl_Position=p.z<-.05?vec4(p.xy/-p.z/k+mid,0.,1.):vec4(9.,9.,9.,1.);gl_PointSize=(2.+b*b*4.6)*dpr;
  c=vec4(mix(vec3(.72,.83,1.),vec3(1.,.8,.6),clamp(s.w*.62,0.,1.)),.42+b*.95);}`;
const SP=`#version 300 es
precision mediump float;in vec4 c;out vec4 o;void main(){float a=c.a*smoothstep(.5,.12,length(gl_PointCoord-.5));o=vec4(c.rgb*a,a);}`;

function prog(a,b){
  const p=gl.createProgram(),own=gl;
  for(const [t,s] of [[gl.VERTEX_SHADER,a],[gl.FRAGMENT_SHADER,b]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);gl.attachShader(p,h)}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)||'link');
  const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const k=gl.getActiveUniform(p,i).name;u[k]=gl.getUniformLocation(p,k)}
  return {p,u,a:n=>own.getAttribLocation(p,n)};
}
function attr(loc,size,stride,off,div){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride*4,off*4);if(div)gl.vertexAttribDivisor(loc,1)}
async function picture(unit,src,o={}){
  const g=o.g||gl,im=typeof src==='string'?new Image():src;if(typeof src==='string'){im.src=src;await im.decode()}
  const old=G['t'+unit];g.activeTexture(g.TEXTURE0+unit);const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);if(!o.g)G['t'+unit]=t;
  o.one?g.texImage2D(g.TEXTURE_2D,0,g.R8,g.RED,g.UNSIGNED_BYTE,im):g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,im);g.generateMipmap(g.TEXTURE_2D);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,o.round?g.REPEAT:g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  const x=g.getExtension('EXT_texture_filter_anisotropic');if(x&&o.sharp)g.texParameterf(g.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,o.sharp);if(old&&!o.g)g.deleteTexture(old);
}
const nums=async u=>new DataView(await(await fetch(u)).arrayBuffer());
async function countries(){                                                                  // the names for the strips, written once on one small picture
  await document.fonts.load('700 26px Schibsted').catch(()=>{});
  const c=mk('canvas'),x=c.getContext('2d');c.width=2048;c.height=176;x.textAlign='center';x.textBaseline='middle';x.font='700 26px Schibsted, sans-serif';
  ANIMALS.forEach((a,i)=>x.fillText(a.p.split(', ').pop(),(i%8)*256+128,Math.floor(i/8)*44+23,240));return picture(5,c);
}
async function borders(){
  const d=await nums('a/borders.bin'),out=[];let o=0;
  const at=()=>{const p=dir(d.getInt16(o+2,true)/32767*90,d.getInt16(o,true)/32767*180);o+=4;return p.map(v=>v*1.0012)};
  while(o<d.byteLength){let k=d.getInt16(o,true);o+=2;let a=at();while(--k){const b=at();out.push(...a,1,0,...b,1,0);a=b}}
  G.v4=gl.createVertexArray();gl.bindVertexArray(G.v4);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(out),gl.STATIC_DRAW);
  attr(G.line.a('w'),3,5,0);attr(G.line.a('s'),2,5,3);gl.bindVertexArray(null);G.nb=out.length/5;
}
/* the night sky behind it: the 5,044 stars you can see by eye, where they really are right now */
const sk=$('#sky');let X=null;
async function startSky(){
  const g=sk.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});if(!g)return;
  try{
    const main=gl;gl=g;let q,w;try{q=prog(VS,SF);w=prog(SV,SP)}finally{gl=main}
    const d=await nums('a/stars.bin'),n=d.byteLength/6,f=new Float32Array(n*4);
    for(let i=0;i<n;i++)f.set([d.getInt16(i*6,true)/32767*Math.PI,d.getInt16(i*6+2,true)/32767*Math.PI/2,d.getUint8(i*6+4)/30-2,d.getUint8(i*6+5)/100-.4],i*4);
    const va=(p,a,k,data)=>{const v=g.createVertexArray();g.bindVertexArray(v);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);const l=p.a(a);g.enableVertexAttribArray(l);g.vertexAttribPointer(l,k,g.FLOAT,false,0,0);return v};
    const v1=va(q,'q',2,new Float32Array([-1,-1,3,-1,-1,3])),v2=va(w,'s',4,f);await picture(0,'a/milky.webp',{g,round:1});
    g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE);X={g,q,w,v1,v2,n};sizeSky();sk.classList.add('on');wake();
  }catch(e){console.warn('sky off:',e.message)}
}
function sizeSky(){if(!X)return;const h=$('#hero'),q=Math.min(devicePixelRatio||1,1.5),w=Math.round(h.offsetWidth*q),t=Math.round(h.offsetHeight*q);if(sk.width!==w||sk.height!==t){sk.width=w;sk.height=t}X.dpr=q}
function drawSky(){
  const {g,q,w}=X,W=sk.width,H=sk.height,mx=(globe.offsetLeft+S/2)/(W/X.dpr)*2-1,my=1-(globe.offsetTop+S/2)/(H/X.dpr)*2,z=.62,k=[z*W/Math.max(W,H),z*H/Math.max(W,H)];
  const turn=((280.46062+360.98564737*(Date.now()/864e5-10957.5))%360)*RAD;
  g.viewport(0,0,W,H);g.useProgram(q.p);g.disable(g.BLEND);g.bindVertexArray(X.v1);g.uniform2f(q.u.mid,mx,my);g.uniform2f(q.u.k,...k);g.uniform1f(q.u.turn,turn);g.uniformMatrix3fv(q.u.M,false,R);g.drawArrays(g.TRIANGLES,0,3);
  g.enable(g.BLEND);g.useProgram(w.p);g.bindVertexArray(X.v2);g.uniform2f(w.u.mid,mx,my);g.uniform2f(w.u.k,...k);g.uniform1f(w.u.turn,turn);g.uniform1f(w.u.dpr,X.dpr);
  g.uniformMatrix3fv(w.u.R,false,[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]]);g.drawArrays(g.POINTS,0,X.n);
}
async function startGL(){
  gl=cv.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'});
  if(!gl)return sheet();
  try{
    G.ball=prog(VS,FS);G.card=prog(VC,FC);G.line=prog(VL,FL);
    const buf=(d,u)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,u||gl.STATIC_DRAW);return b};
    G.v1=gl.createVertexArray();gl.bindVertexArray(G.v1);buf(new Float32Array([-1,-1,3,-1,-1,3]));attr(G.ball.a('q'),2,2,0);
    G.v2=gl.createVertexArray();gl.bindVertexArray(G.v2);const g=[];                         // a gently curved patch
    for(let y=0;y<4;y++)for(let x=0;x<6;x++)for(const [a,b] of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]])g.push((x+a)/3-1,(y+b)/2-1);
    G.nv=g.length/2;buf(new Float32Array(g));attr(G.card.a('q'),2,2,0);
    G.inst=new Float32Array(COUNT*12);G.ib=buf(G.inst,gl.DYNAMIC_DRAW);
    attr(G.card.a('pos'),4,12,0,1);attr(G.card.a('cel'),4,12,4,1);attr(G.card.a('mod'),4,12,8,1);
    G.v3=gl.createVertexArray();gl.bindVertexArray(G.v3);G.pts=new Float32Array(COUNT*15);G.pb=buf(G.pts,gl.DYNAMIC_DRAW);
    attr(G.line.a('w'),3,5,0);attr(G.line.a('s'),2,5,3);
    const grey={round:1,one:1};
    await Promise.all([picture(0,'a/earth.webp',FINE),picture(1,'a/lights.webp',grey),picture(2,'a/clouds.webp',grey),picture(3,'a/relief.webp',grey),picture(4,ATLAS,{sharp:2}),countries(),borders()]);
  }catch(e){console.warn('globe off:',e.message);return sheet()}
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();sheet()});
  ready=1;size();cv.dataset.ready=1;wake();
  const c=navigator.connection||{};if(innerWidth>999&&!c.saveData)setTimeout(finer,1200);
}
async function finer(){                                                                     // the sharper map for bigger screens, sent in thin slices so nothing freezes
  try{
    const b=await createImageBitmap(await(await fetch('a/earth-l.webp')).blob()),w=b.width,h=b.height,N=128,t=gl.createTexture(),beat=()=>new Promise(r=>requestAnimationFrame(r));
    const on=()=>{gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,t)};on();gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(w))+1,gl.RGBA8,w,h);
    for(let y=0;y<h;y+=N){const p=await createImageBitmap(b,0,y,w,N);await beat();while(drag)await beat();if(!gl)return;on();gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,gl.RGBA,gl.UNSIGNED_BYTE,p);p.close()}
    b.close();await beat();on();gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
    const x=gl.getExtension('EXT_texture_filter_anisotropic');if(x)gl.texParameterf(gl.TEXTURE_2D,x.TEXTURE_MAX_ANISOTROPY_EXT,4);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.deleteTexture(G.t0);G.t0=t;cv.dataset.fine=1;wake();
  }catch(e){}
}
/* plain sheet of photos when there is no 3D */
function sheet(){
  if($('#sheet'))return;gl=null;ready=0;root.classList.add('nogl');hint.textContent='Tap an animal to see more';
  const s=mk('div');s.id='sheet';ANIMALS.forEach((a,i)=>{const b=mk('button');b.type='button';b.setAttribute('aria-label',a.n+', '+a.p);b.style.backgroundPosition=cell(i);b.onclick=()=>show(i,b);s.append(b)});
  const h=$('#hero');innerWidth<700?h.prepend(s):h.append(s);
}
function size(){
  S=globe.offsetWidth;const q=Math.min(devicePixelRatio||1,2),w=Math.round(Math.min(S*q,innerWidth<1000?1150:1750));
  if(cv.width!==w){cv.width=cv.height=w}sizeSky();
  wake();
}
function matrix(){const a=cam.la*RAD,l=cam.lo*RAD,ca=Math.cos(a),sa=Math.sin(a),cl=Math.cos(l),sl=Math.sin(l);R=[cl,0,-sl,-sl*sa,ca,-cl*sa,sl*ca,sa,cl*ca]}
const view=w=>[R[0]*w[0]+R[1]*w[1]+R[2]*w[2],R[3]*w[0]+R[4]*w[1]+R[5]*w[2],R[6]*w[0]+R[7]*w[1]+R[8]*w[2]];
const flat=p=>[S/2*(1+F*p[0]/(D-p[2])),S/2*(1-F*p[1]/(D-p[2]))];
const edge=(c,x,y)=>{const o=[0,1,2].map(k=>c.c[k]+c.e[k]*x*CARDW*c.k+c.n[k]*y*CARDH*c.k),l=Math.hypot(...o);const p=view(o.map(v=>v/l*c.rad)),m=view(c.c);return flat([p[0]*.58+.42*c.rad*(m[0]+x*CARDW*c.k),p[1]*.58+.42*c.rad*(m[1]+y*CARDH*c.k),p[2]*.58+.42*c.rad*m[2]])};

function draw(){
  const {u:a}=G.ball,{u:b}=G.card,{u:c}=G.line,W=cv.width,RT=[R[0],R[1],R[2],R[3],R[4],R[5],R[6],R[7],R[8]];
  const RC=[R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]];                                  // world to view, by columns
  gl.viewport(0,0,W,W);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(true);
  gl.useProgram(G.ball.p);gl.bindVertexArray(G.v1);gl.uniform1f(a.f,F);gl.uniform1f(a.D,D);gl.uniform1f(a.map,grow*.85);gl.uniform1f(a.px,3/W);
  gl.uniform1f(a.drift,performance.now()/9e6);gl.uniformMatrix3fv(a.M,false,RT);gl.uniform3fv(a.sun,sun);gl.uniform1i(a.day,0);gl.uniform1i(a.lights,1);gl.uniform1i(a.clouds,2);gl.uniform1i(a.relief,3);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.useProgram(G.line.p);gl.uniform1f(c.f,F);gl.uniform1f(c.D,D);gl.uniform1f(c.dpr,W/600);gl.uniformMatrix3fv(c.R,false,RC);gl.uniform1f(c.pt,0);
  gl.depthMask(false);gl.bindVertexArray(G.v4);gl.uniform4f(c.ink,.86,.93,1,.34);gl.drawArrays(gl.LINES,0,G.nb);gl.depthMask(true);
  let vis=0;
  card.forEach((q,i)=>{
    const h=height(ANIMALS[i]),lit=clamp((h+9)/19,0,1),o=i*12,s=q.k*q.vis;vis+=q.vis;
    G.inst.set([q.la*RAD,q.lo*RAD,q.rad,0,(i%8)/8,Math.floor(i/8)/4,0,0,CARDW*s,CARDH*s,(.84+.18*lit)*(1-q.hov)+1.08*q.hov,picks.includes(i)?1:0],o);
    const t=dir(...ANIMALS[i].ll),here=open===i;
    G.pts.set([...t,1,0,...q.c.map(v=>v*(q.vis>.5?q.rad-.004:1)),1,0],i*10);
    G.pts.set([...t.map(v=>v*1.006),here?17*grow:q.vis>.3?6:0,1],COUNT*10+i*5);
  });
  if(vis>.02){
    gl.useProgram(G.card.p);gl.bindVertexArray(G.v2);gl.bindBuffer(gl.ARRAY_BUFFER,G.ib);gl.bufferSubData(gl.ARRAY_BUFFER,0,G.inst);
    gl.uniform1f(b.f,F);gl.uniform1f(b.D,D);gl.uniformMatrix3fv(b.R,false,RC);gl.uniform1i(b.sheet,4);gl.uniform1i(b.names,5);gl.uniform1f(b.cap,CAP/CARDH);gl.uniform1f(b.line,.0055);
    gl.depthMask(false);gl.uniform1f(b.shade,1);gl.drawArraysInstanced(gl.TRIANGLES,0,G.nv,COUNT);
    gl.depthMask(true);gl.uniform1f(b.shade,0);gl.drawArraysInstanced(gl.TRIANGLES,0,G.nv,COUNT);
  }
  gl.useProgram(G.line.p);gl.bindVertexArray(G.v3);gl.bindBuffer(gl.ARRAY_BUFFER,G.pb);gl.bufferSubData(gl.ARRAY_BUFFER,0,G.pts);
  gl.uniform4f(c.ink,.93,.96,1,.75);
  if(vis>1){gl.drawArrays(gl.LINES,0,COUNT*2)}
  gl.uniform1f(c.pt,1);gl.drawArrays(gl.POINTS,COUNT*2,COUNT);
}
function frame(now){
  raf=0;if(!ready)return;
  const dt=Math.min(.05,(now-last)/1000||.016);last=now;let go=false;
  const ease=(v,t,s)=>{const n=calm?t:v+(t-v)*(1-Math.exp(-dt/s));if(Math.abs(t-n)<.002)return t;go=true;return n};
  if(cam.tlo!=null){
    const d=((cam.tlo-cam.lo)%360+540)%360-180,e=cam.tla-cam.la;
    if(calm||Math.abs(d)+Math.abs(e)<.04){cam.lo=cam.tlo;cam.la=cam.tla;cam.tlo=null}
    else{const k=1-Math.exp(-dt/.1);cam.lo+=d*k;cam.la+=e*k;go=true}
  }else if(!drag&&(Math.abs(cam.v)>.4||Math.abs(cam.w)>.4)){
    cam.lo+=cam.v*dt;cam.la=clamp(cam.la+cam.w*dt,-55,62);const k=Math.exp(-dt/.42);cam.v*=k;cam.w*=k;go=true;
  }else if(idle&&open<0&&!drag&&hot<0){if(idleFor>0)cam.lo+=3*dt;idleFor+=dt;if(idleFor>80)idle=false;go=true}
  if(drag)go=true;
  matrix();
  card.forEach((q,i)=>{
    const f=clamp(view(q.c)[2],0,1),h=open<0&&(hot===i||focusCard===i)?1:0;
    q.hov=ease(q.hov,h,.07);q.vis=ease(q.vis,open<0?1:0,.08);
    q.k=(.84+.24*f*f)*(1+.2*q.hov);q.rad=1.1+.06*q.hov+.03*f;
  });
  grow=ease(grow,open<0?0:1,.12);
  draw();if(X&&open<0&&seen)drawSky();label();
  if(go)wake();
}
function wake(){if(!raf&&ready&&(seen||open>=0)&&!document.hidden)raf=requestAnimationFrame(frame)}
function rest(){idle=false}
function face(i){cam.v=cam.w=0;cam.tla=clamp(ANIMALS[i].ll[0]*.94,-55,66);cam.tlo=ANIMALS[i].ll[1];wake()}

let tipFor=-1;
function label(){
  const i=focusCard>=0?focusCard:hot;
  if(i<0||open>=0||drag&&drag.moved>6){if(tipFor>=0){tip.hidden=true;tipFor=-1}return}
  const a=ANIMALS[i];
  if(tipFor!==i){tip.hidden=false;tip.firstChild.textContent=a.n;tip.lastChild.textContent=`${a.p.split(', ')[0]}, ${clock(a)} now`;tipFor=i;tip._w=tip.offsetWidth}
  const p=edge(card[i],0,-1),x=globe.getBoundingClientRect().left;
  tip.style.transform=`translate(${clamp(p[0]-tip._w/2,8-x,innerWidth-24-x-tip._w).toFixed(1)}px,${(p[1]+8).toFixed(1)}px)`;
}
function hit(e){                                                                             // which photo is under the pointer, using its four corners on screen
  const b=cv.getBoundingClientRect(),x=(e.clientX-b.left)*S/b.width,y=(e.clientY-b.top)*S/b.height;let best=-1,top=-9;
  card.forEach((c,i)=>{
    const z=view(c.c)[2]*c.rad;if(z<.1||z<top)return;const q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(k=>edge(c,...k));
    if(q.every((p,k)=>{const n=q[(k+1)%4];return(n[0]-p[0])*(y-p[1])-(n[1]-p[1])*(x-p[0])<=0})){top=z;best=i}
  });
  return best;
}
cv.addEventListener('pointerdown',e=>{
  if(e.button||open>=0)return;rest();cam.tlo=null;cam.v=cam.w=0;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,moved:0,touch:e.pointerType==='touch'};
  if(!drag.touch)cv.setPointerCapture(e.pointerId);wake();
});
cv.addEventListener('pointermove',e=>{
  if(!drag){if(e.pointerType==='touch')return;const h=hit(e);if(h!==hot){hot=h;cv.classList.toggle('hot',h>=0);if(h>=0)preload(h);wake()}return}
  if(e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(4,e.timeStamp-drag.t)/1000,k=57.3/(S/3)*.92;
  drag.moved+=Math.abs(dx)+Math.abs(dy);if(drag.moved>6){cv.classList.add('drag');hot=-1}
  cam.lo-=dx*k;const up=drag.touch?0:dy*k;cam.la=clamp(cam.la+up,-55,62);
  cam.v=cam.v*.6-dx*k/dt*.4;cam.w=cam.w*.6+up/dt*.4;
  drag.x=e.clientX;drag.y=e.clientY;drag.t=e.timeStamp;wake();
});
function drop(e){
  if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;cv.classList.remove('drag');
  if(e.timeStamp-d.t>90)cam.v=cam.w=0;cam.v=clamp(cam.v,-260,260);cam.w=clamp(cam.w,-120,120);
  if(e.type==='pointerup'&&d.moved<(d.touch?14:7)){cam.v=cam.w=0;const h=hit(e);if(h>=0)show(h)}
  wake();
}
cv.addEventListener('pointerup',drop);cv.addEventListener('pointercancel',drop);
cv.addEventListener('pointerleave',()=>{if(hot>=0&&!drag){hot=-1;cv.classList.remove('hot');wake()}});

/* ---------- one animal, big ---------- */
const ORDER=card.map(c=>c.i).sort((a,b)=>ANIMALS[a].ll[1]-ANIMALS[b].ll[1]);                 // west to east, so "next" travels round the world
const V=$('#view'),box=$('#box'),vImg=$('#vImg'),big=$('#big');let from=null,back0=null,closing=0;
const beside=(i,d)=>ORDER[(ORDER.indexOf(i)+d+COUNT)%COUNT];
function runs(m){                                                                           // months that follow each other: [[1,2],[6,10]]
  if(m.length===12)return[[1,12]];const r=[];for(const k of m)if(!m.includes(k===1?12:k-1)){let e=k;while(m.includes(e%12+1))e=e%12+1;r.push([k,e])}return r.sort((a,b)=>a[0]-b[0]);
}
const run=([k,e])=>k===e?MON[k-1]:`${MON[k-1]} ${e===k%12+1?'and':'to'} ${MON[e-1]}`;
const months=m=>m.length===12?'all year':runs(m).map(run).join(', or ');
const spans=m=>runs(m).map(r=>(r[0]===r[1]||r[1]===r[0]%12+1?'in ':'from ')+run(r)).join(', or ');
function nowLine(i){const a=ANIMALS[i],r=rightNow(a);$('#vNow').textContent=`It is ${r.time} there, ${r.light}. ${r.does===a.off?r.does:'Most likely: '+low(r.does)}.`}
function fill(i){
  const a=ANIMALS[i];$('#vN').textContent=a.n;$('#vP').textContent=a.p;$('#vT').textContent=a.t;nowLine(i);
  $('#vM').textContent=(a.m.length===12?'You can go all year.':`Go ${spans(a.m)}.`)+` ${MON[a.pk-1]} is the best month.`;
  $('#vC').textContent=`${ORDER.indexOf(i)+1} of ${COUNT}, going east. ${a.by?'Photo: '+a.by:'AI-made picture'}.`;
  big.setAttribute('aria-label',`${a.n}, ${a.p}`);if(!B){vImg.src=file(i);vImg.alt=`${a.n}, ${a.p}`;vImg.style.objectPosition=`${a.f[0]*100}% ${a.f[1]*100}%`}
  for(const [q,k] of [['#prev',-1],['#next',1]]){const j=beside(i,k),b=$(q);b.querySelector('.th').style.backgroundPosition=cell(j);b.querySelector('b').textContent=ANIMALS[j].n}
  button();
}
function button(){
  if(open<0)return;const b=$('#vAdd'),on=picks.includes(open),full=!on&&picks.length>2;
  b.textContent=on?'Added. Take it off':full?'Your trip is full':'Add to my trip';b.classList.toggle('added',on);b.disabled=full;
  $('#toTrip').hidden=!picks.length;$('#toTrip').textContent=`See my trip (${picks.length})`;
}

/* The big photo is drawn with its depth: a second small picture says how near every point is.
   So the animal stands in front of its world, things float behind it, and there is no frame. */
const AR=2528/1696, FB=`#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D pA,dA,pB,dB;uniform vec4 plA,plB;uniform vec2 fA,fB,box,org,m;uniform float t,had,side,reg,tall,zA,zB;
vec4 look(sampler2D P,sampler2D Z,vec4 pl,vec2 f,float zoom,vec2 s,out float z){
  vec2 u=f+((s-pl.xy)/pl.zw-f)/zoom,q;float n=1.,g=0.,l=0.;                    // walk from near to far until something is there
  for(int k=0;k<=16;k++){n=1.-float(k)/16.;q=u+m*(n-.38);z=texture(Z,q).r;if(z>=n)break;l=n-z;}
  g=z-n;n+=l>0.?g/(g+l)/16.:0.;q=u+m*(n-.38);z=texture(Z,q).r;
  vec3 c=texture(P,q).rgb*.96;
  float a=tall>.5?1.-smoothstep(.6,.93,s.y/box.y-z*.06):1.-smoothstep(reg*.6,reg*1.05,s.x/box.x-z*.055);
  c*=tall>.5?1.:mix(1.,.34,smoothstep(.7,1.,s.y/box.y)*(1.-z*.35));return vec4(c*a,a);
}
void main(){
  vec2 s=vec2(v.x*.5+.5,.5-v.y*.5)*box;float z,y=0.;vec4 a=look(pA,dA,plA,fA,zA,s,z),b=vec4(0.);
  if(t<1.&&had>.5)b=look(pB,dB,plB,fB,zB,s,y);
  float far=side==0.?length(s-org)/length(box):side>0.?1.-s.x/(box.x*reg):s.x/(box.x*reg);
  float k=smoothstep(0.,.24,t*1.5-(1.-z)*.5-clamp(far,0.,1.)*.76);                                    // near things first: the animal, then its world
  o=mix(b,a,k);o.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/220.*o.a;
}`, VP=`#version 300 es
in vec4 s;out float z;out vec2 at;out float al;uniform vec2 box,m;uniform float time,kind,reg,dpr;
void main(){z=s.z;float n=.35+z*z*1.3;vec2 p;
  if(kind<1.5)p=vec2(s.x+sin(time*.5*n+s.w*40.)*.02+time*.006,s.y+time*.055*n);                       // snow
  else if(kind<2.5)p=vec2(s.x+sin(time*.3+s.w*40.)*.012,s.y-time*.012*n);                             // sea
  else p=vec2(s.x+time*.008*n,s.y+sin(time*.25+s.w*40.)*.03-time*.003);                               // dust
  p=fract(p)*1.1-.05;at=p*vec2(box.x*max(reg,.8),box.y)-m*vec2(1.,1.)*box.x*(z-.38);
  gl_Position=vec4(at.x/box.x*2.-1.,1.-at.y/box.y*2.,0.,1.);
  gl_PointSize=(kind<1.5?2.+z*z*13.:kind<2.5?1.5+z*z*8.:1.2+z*z*6.)*dpr;al=(kind<1.5?.8:kind<2.5?.5:.55)*(1.-z*.45)*(.55+.45*sin(time*(.4+s.w)+s.w*60.));}`, FP=`#version 300 es
precision highp float;in float z;in vec2 at;in float al;out vec4 o;uniform sampler2D dA;uniform vec4 plA;uniform vec2 box,m;uniform float kind,reg,tall,k;
void main(){float d=texture(dA,(at-plA.xy)/plA.zw).r;float a=al*k*smoothstep(.5,.08,length(gl_PointCoord-.5))*smoothstep(.1,-.02,d-z-.1);
  a*=tall>.5?1.-smoothstep(.6,.95,at.y/box.y):1.-smoothstep(reg*.6,reg*1.02,at.x/box.x);vec3 c=kind<1.5?vec3(.95,.97,1.):kind<2.5?vec3(.7,.92,.95):vec3(1.,.88,.66);o=vec4(c*a,a*.6);}`;
let B=null,BT={t:1,dur:1,side:0,org:[0,0],cur:-1,old:-1,dir:1},mx=0,my=0,tx=0,ty=0,pushed=0,gr=0,gt=0;
const pics={};
function startBig(){
  const g=big.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'high-performance'});if(!g)return V.classList.add('flat');
  try{
    const main=gl;let q,w;gl=g;try{q=prog(VS,FB);w=prog(VP,FP)}finally{gl=main}
    const va=(p,a,n,data)=>{const v=g.createVertexArray();g.bindVertexArray(v);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,data,g.STATIC_DRAW);const l=p.a(a);g.enableVertexAttribArray(l);g.vertexAttribPointer(l,n,g.FLOAT,false,0,0);return v};
    const n=170,r=new Float32Array(n*4).map(()=>Math.random());B={g,q,w,n,v1:va(q,'q',2,new Float32Array([-1,-1,3,-1,-1,3])),v2:va(w,'s',4,r)};
    B.none=skin(new ImageData(1,1));
    for(const [x,v,k,l] of [[q,B.v1,g.TRIANGLES,3],[w,B.v2,g.POINTS,1]]){g.useProgram(x.p);g.bindVertexArray(v);for(let i=0;i<4;i++){g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,B.none)}g.drawArrays(k,0,l)}g.flush();   // one hidden draw, so the first open is smooth
    if(!(navigator.connection||{}).saveData)setTimeout(()=>preload(ANIMALS.findIndex(a=>a.id==='pheagle')),2200);
   big.addEventListener('webglcontextlost',e=>{e.preventDefault();B=null;V.classList.add('flat');if(open>=0)fill(open)});
  }catch(e){console.warn('depth off:',e.message);B=null;V.classList.add('flat')}
}
function skin(im){const g=B?B.g:big.getContext('webgl2'),t=g.createTexture();g.activeTexture(g.TEXTURE7);g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,im);
  for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);return t}
const file=i=>{const w=Math.max(innerWidth*(innerWidth<1000?1:.78),innerHeight*(innerWidth<1000?.5:1)*AR)*Math.min(devicePixelRatio||1,1.5);return `a/${ANIMALS[i].id}${w<1000?'-m':w<1650?'':'-l'}.webp`};
const bits=async u=>createImageBitmap(await(await fetch(u)).blob());
const tiny=new Image();
function preload(i){                                                                        // a small copy from the shared sheet right away, then the sharp one with its depth
  if(!B)return;if(pics[i])return pics[i].used=performance.now();
  const q=pics[i]={used:performance.now(),p:B.none,d:B.none};
  if(tiny.complete&&tiny.naturalWidth){const c=mk('canvas'),k=tiny.naturalWidth/8;c.width=k;c.height=k*2/3;c.getContext('2d').drawImage(tiny,(i%8)*k,Math.floor(i/8)*c.height,k,c.height,0,0,k,c.height);q.p=q.t=skin(c)}
  bits(`a/d/${ANIMALS[i].id}.webp`).then(b=>{if(B&&pics[i]===q){q.d=skin(b);glide()}b.close()}).catch(()=>{});
  bits(file(i)).then(b=>{if(B&&pics[i]===q){q.p=skin(b);if(q.t)B.g.deleteTexture(q.t);q.sharp=1;glide()}b.close()}).catch(()=>{if(pics[i]===q&&!q.t)delete pics[i]});
  const k=Object.keys(pics);if(k.length>7){const o=k.filter(j=>+j!==i&&+j!==BT.cur&&+j!==BT.old).sort((a,b)=>pics[a].used-pics[b].used)[0];if(o!=null){for(const t of [pics[o].p,pics[o].d])if(t!==B.none)B.g.deleteTexture(t);delete pics[o]}}
}
function turn(i,o){                                                                         // o: side (0 = from a point, 1 or -1 = from that side), org, dir 1 in, -1 out
  if(!B)return;preload(i);const r=o.dir<0;if(!r&&BT.cur!==i){BT.old=o.side?BT.cur:-1;BT.cur=i}
  Object.assign(BT,{side:o.side||0,org:o.org||[box.offsetWidth*.4,box.offsetHeight*.5],dir:r?-1:1,dur:calm?1:o.side?720:r?380:680,at:performance.now(),t:calm?(r?0:1):r?1:0});glide();
}
function place(i,W,H,reg){                                                                  // cover the space, and keep the face in it
  const f=ANIMALS[i].f,w=W*reg,h=Math.max(H,w/AR)*1.08,p=h*AR,lim=(v,a)=>clamp(v,a+p*0,0);return[clamp(w*.46-f[0]*p,w-p*.985,-p*.015),clamp(H*.42-f[1]*h,H-h*.985,-h*.015),p,h];
}
function glide(){if(!gr&&B&&!V.hidden&&!document.hidden)gr=requestAnimationFrame(paint)}
function paint(now){
  gr=0;if(!B||V.hidden||BT.cur<0)return;const {g,q,w}=B,W=box.offsetWidth,H=box.offsetHeight,dt=Math.min(.05,(now-gt)/1000||.016),dpr=Math.min(devicePixelRatio||1,1.5,2300/W),tall=innerWidth<1000,reg=tall?1:.74;gt=now;
  const pw=Math.round(W*dpr),ph=Math.round(H*dpr);if(big.width!==pw||big.height!==ph){big.width=pw;big.height=ph}
  if(!calm){const e=clamp((now-BT.at)/BT.dur,0,1);BT.t=BT.dir>0?1-(1-e)**1.8:1-e*e*(3-2*e)}
  const idleX=Math.sin(now/2600)*.55,idleY=Math.sin(now/3700)*.3,s=now-pushed<2500?1:0,k=1-Math.exp(-dt/.22);
  if(!calm){mx+=((s?tx:idleX)-mx)*k*(s?1:.25);my+=((s?ty:idleY)-my)*k*(s?1:.25)}
  const A=pics[BT.cur],O=BT.old>=0&&pics[BT.old],a=place(BT.cur,W,H,reg),b=O?place(BT.old,W,H,reg):a,amp=tall?.028:.019,m=[-mx*amp,-my*amp*.8],bind=(n,t)=>{g.activeTexture(g.TEXTURE0+n);g.bindTexture(g.TEXTURE_2D,t)};
  g.viewport(0,0,pw,ph);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);g.disable(g.BLEND);g.useProgram(q.p);const u=q.u;
  bind(0,A.p);bind(1,A.d);bind(2,O?O.p:B.none);bind(3,O?O.d:B.none);g.uniform1i(u.pA,0);g.uniform1i(u.dA,1);g.uniform1i(u.pB,2);g.uniform1i(u.dB,3);
  g.uniform4f(u.plA,...a);g.uniform4f(u.plB,...b);g.uniform2f(u.fA,...ANIMALS[BT.cur].f);g.uniform2f(u.fB,...ANIMALS[Math.max(BT.old,0)].f);g.uniform2f(u.box,W,H);g.uniform2f(u.org,...BT.org);g.uniform2f(u.m,...m);
  g.uniform1f(u.t,BT.t);g.uniform1f(u.had,O?1:0);g.uniform1f(u.side,BT.side);g.uniform1f(u.reg,reg);g.uniform1f(u.tall,tall?1:0);g.uniform1f(u.zA,1+.1*(1-BT.t));g.uniform1f(u.zB,1+.08*BT.t);
  g.bindVertexArray(B.v1);g.drawArrays(g.TRIANGLES,0,3);
  const air={snow:1,sea:2,dust:3}[ANIMALS[BT.cur].air];
  if(air&&!calm&&A.d!==B.none){const p=w.u;g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);g.useProgram(w.p);g.bindVertexArray(B.v2);g.uniform1i(p.dA,1);g.uniform4f(p.plA,...a);g.uniform2f(p.box,W,H);g.uniform2f(p.m,...m);
    g.uniform1f(p.time,now/1000%4000);g.uniform1f(p.kind,air);g.uniform1f(p.reg,reg);g.uniform1f(p.tall,tall?1:0);g.uniform1f(p.dpr,dpr);g.uniform1f(p.k,clamp(BT.t*2-1,0,1));g.drawArrays(g.POINTS,0,tall?70:B.n)}
  if(!calm)glide();
}
V.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;pushed=performance.now();tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1});

function park(){                                                                            // the globe becomes the small map in the panel
  const s=$('#spot').getBoundingClientRect(),x=globe.offsetLeft+S/2,y=globe.offsetTop+S/2;
  globe.style.transform=`translate(${s.left+s.width/2-x}px,${s.top+s.height/2+scrollY-y}px) scale(${s.width/(S/3*2.12)})`;
}
function point(i,el){                                                                       // where on the screen the photo comes from
  if(el){const r=el.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]}
  if(!ready)return null;const b=globe.getBoundingClientRect(),m=edge(card[i],0,0),x=b.left+m[0],y=b.top+m[1];return y>0&&y<innerHeight?[x,y]:null;
}
function show(i,el,quiet){
  if(open>=0)return;clearTimeout(closing);rest();from=document.activeElement;back0=el||null;
  const org=point(i,el),inView=globe.getBoundingClientRect().bottom>60;
  V.hidden=false;V.classList.remove('out');V.scrollTop=0;open=i;hot=focusCard=-1;cv.classList.remove('hot');card[i].vis=0;BT.cur=-1;
  root.classList.add('open');fill(i);for(const e of [$('#main'),$('#top'),$('footer')])e.inert=true;
  if(!inView){globe.style.transition='none';park();globe.offsetWidth;globe.style.transition='';if(!calm)globe.animate([{opacity:0},{opacity:1}],300)}else park();
  face(i);turn(i,{org});if(!quiet)history.pushState({a:i},'');
  $('#vN').focus({preventScroll:true});bar();
  setTimeout(()=>{if(open>=0){preload(beside(open,1));preload(beside(open,-1))}},350);
}
function swap(d){
  if(open<0)return;const i=beside(open,d);open=i;card.forEach(c=>c.vis=Math.min(c.vis,.0));fill(i);park();face(i);turn(i,{side:d});
  if(!calm)for(const e of [$('.who'),$('#vNow'),$('#vT'),$('#vM')])e.animate([{opacity:0,transform:`translateX(${d*18}px)`},{opacity:1,transform:'none'}],{duration:320,easing:'cubic-bezier(.22,.7,.2,1)'});
  setTimeout(()=>{if(open===i)preload(beside(i,d))},300);
}
function hide(){
  if(open<0)return;const i=open;open=-1;root.classList.remove('open');for(const e of [$('#main'),$('#top'),$('footer')])e.inert=false;
  globe.style.transform='';matrix();V.classList.add('out');turn(i,{org:point(i,back0&&back0.isConnected?back0:null),dir:-1});
  closing=setTimeout(()=>{if(open<0){V.hidden=true;V.classList.remove('out')}},calm?0:390);
  if(from&&from.isConnected&&from!==document.body)from.focus({preventScroll:true});
  wake();bar();
}
const leave=()=>{if(history.state&&history.state.a!=null)history.back();else hide()};
addEventListener('popstate',()=>{if(open>=0)hide()});
$('#back').onclick=$('#spot').onclick=leave;$('#toTrip').onclick=()=>{leave();setTimeout(()=>jump($('#plan')),80)};$('#prev').onclick=()=>swap(-1);$('#next').onclick=()=>swap(1);
$('#vAdd').onclick=()=>pick(open);
V.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();leave()}
  else if(e.key==='ArrowRight'||e.key==='ArrowDown'){e.preventDefault();swap(1)}
  else if(e.key==='ArrowLeft'||e.key==='ArrowUp'){e.preventDefault();swap(-1)}
  else if(e.key==='Tab'){const f=[...V.querySelectorAll('button')].filter(b=>b.offsetWidth&&!b.disabled),a=document.activeElement;if(e.shiftKey&&(a===f[0]||a.id==='vN')){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&a===f[f.length-1]){e.preventDefault();f[0].focus()}}
});
let wAt=0,wMove=0,wSum=0,wGone=false;                                                                    // one scroll or trackpad swipe moves one animal
V.addEventListener('wheel',e=>{
  if(innerWidth<1000&&V.scrollHeight>V.clientHeight+4)return;e.preventDefault();
  const n=performance.now(),d=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;if(n-wAt>220){wSum=0;wGone=false}wAt=n;wSum+=d;
  const notch=Math.abs(d)>=80;if(Math.abs(wSum)>=(notch||!wGone?24:260)&&n-wMove>(notch?240:520)){wMove=n;wGone=true;swap(wSum>0?1:-1);wSum=0}
},{passive:false});
let sw=null;
box.addEventListener('pointerdown',e=>{if(!e.target.closest('button'))sw={x:e.clientX,y:e.clientY}});
addEventListener('pointerup',e=>{if(!sw)return;const dx=e.clientX-sw.x,dy=e.clientY-sw.y;sw=null;if(open>=0&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.3)swap(dx<0?1:-1)});
addEventListener('pointercancel',()=>sw=null);
box.addEventListener('dragstart',e=>e.preventDefault());

/* ---------- every animal as a plain list, for keyboards and screen readers ---------- */
ORDER.forEach(i=>{const a=ANIMALS[i],b=mk('button','',`${a.n}, ${a.p}`);b.type='button';b.onclick=()=>show(i);b.onfocus=()=>{rest();focusCard=i;face(i)};b.onblur=()=>{focusCard=-1;wake()};const li=mk('li');li.append(b);$('#all').append(li)});

/* ---------- the trip ---------- */
const gap=(a,b)=>{const d=Math.abs(a-b)%12;return Math.min(d,12-d)};
function best(ids){                                                                         // the shared month closest to everyone's best one
  const A=ids.map(i=>ANIMALS[i]),c=MON.map((_,k)=>k+1).filter(k=>A.every(a=>a.m.includes(k)));
  return c.length?{k:c.sort((x,y)=>A.reduce((s,a)=>s+gap(x,a.pk)-gap(y,a.pk),0))[0],all:c.sort((x,y)=>x-y)}:null;
}
function trips(ids){
  if(!ids.length)return[];const w=best(ids);if(w)return[{ids,k:w.k,all:w.all}];
  if(ids.length===3)for(const s of [[0,1,2],[0,2,1],[1,2,0]]){const p=[ids[s[0]],ids[s[1]]],b=best(p);if(b)return[{ids:p,k:b.k,all:b.all},{ids:[ids[s[2]]],k:ANIMALS[ids[s[2]]].pk}]}
  return ids.map(i=>({ids:[i],k:ANIMALS[i].pk}));
}
let full=false;
function pick(i){
  const at=picks.indexOf(i);full=false;
  if(at>=0)picks.splice(at,1);else if(picks.length>2)full=true;else picks.push(i);
  try{sessionStorage.tanawPicks=picks.map(p=>ANIMALS[p].id)}catch(e){}
  update();
}
function update(){
  const T=trips(picks),names=ids=>list(ids.map(i=>say(ANIMALS[i])));
  $('#n').textContent=picks.length;$('.mine').classList.toggle('has',picks.length>0);
  $('.mine').setAttribute('aria-label',`My trip, ${picks.length} ${picks.length===1?'animal':'animals'}`);
  const P=$('#planBody'),out=[];
  if(!picks.length){const a=mk('a','btn line','Go to the globe');a.href='#hero';out.push(mk('p','','Nothing here yet. Open an animal on the globe and press “Add to my trip”.'),a)}
  else{
    const ul=mk('ul','pk');picks.forEach(i=>{const a=ANIMALS[i],li=mk('li'),th=mk('span','th'),x=mk('button');th.style.backgroundPosition=cell(i);x.type='button';x.setAttribute('aria-label','Remove '+a.n);x.innerHTML='<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14"/></svg>';x.onclick=()=>{pick(i);$('#plan').focus({preventScroll:true})};const nm=mk('button','nm',a.n);nm.type='button';nm.onclick=()=>show(i,th);li.append(th,nm,x);ul.append(li)});out.push(ul);
    if(full)out.push(mk('p','warn','Three is the most for one list. Take one off first.'));
    const r=mk('div','res'),days=T.map(t=>t.ids.reduce((s,i)=>s+ANIMALS[i].days,0)+2*(t.ids.length-1)),cost=picks.reduce((s,i)=>s+ANIMALS[i].cost,0);
    if(T.length===1){r.append(mk('p','',picks.length>1?'The month they share':'Best month'),mk('p','big',MON[T[0].k-1]));
      const o=(T[0].all||[]).filter(k=>k!==T[0].k);if(o.length)r.append(mk('p','','Also good: '+months(o)+'.'))}
    else{r.append(mk('p','',`They do not share a month, so this is ${T.length===2?'two':'three'} trips.`));T.forEach(t=>r.append(mk('p','big sm',MON[t.k-1]),mk('p','','For the '+names(t.ids)+'.')))}
    const dl=mk('dl');const put=(a,b)=>dl.append(mk('dt','',a),mk('dd','',b));
    put('Time away',days.map(d=>d+(d===1?' day':' days')).join(' + '));put('For one person, no flights','about $'+cost.toLocaleString('en-US'));
    const go=mk('a','btn go2','Send this list');go.href='#ask';r.append(dl,go);out.push(r);
  }
  P.replaceChildren(...out);
  const sel=$('#fMonth'),opts=T.map(t=>t.k),rest=MON.map((_,k)=>k+1).filter(k=>!opts.includes(k));
  sel.replaceChildren(...[...opts,...rest].map(k=>{const o=mk('option','',MON[k-1]+(opts.includes(k)?' (best)':''));o.value=k;return o}),new Option('Not sure yet','0'));
  if(!picks.length)sel.value='0';
  $('#chosen').textContent=picks.length?`${names(picks).replace(/^./,c=>c.toUpperCase())}. ${T.length===1?`Best in ${MON[T[0].k-1]}.`:`Best as ${T.length===2?'two':'three'} trips, in ${list(T.map(t=>MON[t.k-1]))}.`}`:'You have not picked an animal yet. That is fine, tell us in the call.';
  button();bar();wake();
}
const jump=e=>{e.scrollIntoView({behavior:calm?'auto':'smooth',block:'start'});e.focus({preventScroll:true})};
document.addEventListener('click',e=>{const a=e.target.closest('a[href="#plan"],a[href="#ask"]');if(!a)return;e.preventDefault();a.hash==='#plan'?jump($('#plan')):($('#form').scrollIntoView({behavior:calm?'auto':'smooth'}),setTimeout(()=>$('#fName').focus({preventScroll:true}),calm?0:500))});

/* small bar on phones and tablets, so the trip is always one tap away */
const mini=mk('a','mini');mini.href='#plan';document.body.append(mini);let planSeen=false,dayOn=false;
function bar(){
  const T=trips(picks);mini.hidden=!picks.length||planSeen||open>=0||innerWidth>1180;
  if(picks.length)mini.replaceChildren(mk('b','',`${picks.length} ${picks.length===1?'animal':'animals'}, ${T.length===1?'best in '+MON[T[0].k-1]:T.length+' trips'}`),mk('span','','See my trip'));
}
new IntersectionObserver(e=>{for(const x of e){if(x.target.id==='hero')seen=x.isIntersecting;else x.target._in=x.isIntersecting}planSeen=!!($('#plan')._in||$('#ask')._in);wake();bar()},{threshold:0}).observe($('#hero'));
const io=new IntersectionObserver(e=>{for(const x of e)x.target._in=x.isIntersecting;planSeen=!!($('#plan')._in||$('#ask')._in);bar()});io.observe($('#plan'));io.observe($('#ask'));

/* ---------- one day: each photo opens from the animal's eye ---------- */
const DAY=[
  {f:'lion',e:[.435,.395],m:405,h:'Coffee in the dark',t:'The lions are finishing their night. You can hear them from the camp.'},
  {f:'rhinos',e:[.44,.70],m:450,h:'The gate opens at sunrise',t:'First light is the best light, and everything is still out.'},
  {f:'impala',e:[.497,.285],m:750,h:'Hide from the heat',t:'The animals do it, so you do it too. Lunch, a nap, and a look at your photos with the guide.'},
  {f:'rhino',e:[.445,.415],m:990,h:'Back to the waterhole',t:'Engine off, windows down. You wait, and they come to you.'},
  {f:'elephant',e:[.475,.37],m:1110,h:'Out before the gate closes',t:'After dinner the waterhole in camp is lit. Sit there as late as you like.'}
];
const eyes=$('#eyes'),mom=$('#moments'),day=$('#day'),clk=$('#clock');let near=false,at=-1;
DAY.forEach((d,i)=>{const im=mk('img');im.alt='';im.dataset.src=`a/${d.f}${innerWidth*Math.min(devicePixelRatio||1,2)<1000?'-m':''}.webp`;im.style.objectPosition=`${clamp(d.e[0]*100+(d.f==='rhinos'?14:4),0,100)}% 50%`;eyes.append(im);d.im=im;
  const m=mk('div',i?'':'on');m.append(mk('h3','',d.h),mk('p','',d.t));mom.append(m);d.mo=m});
clk.replaceChildren(...'06:45'.split('').map(c=>{const s=mk('span','',c);s.style.cssText=`display:inline-block;text-align:center;width:${c===':'?.24:.47}em`;return s}));
function scrub(){
  const r=day.getBoundingClientRect(),W=innerWidth,H=$('.stage').offsetHeight,p=clamp(-r.top/(r.height-H),0,1)*(DAY.length-1);
  DAY.forEach((d,i)=>{
    const o=i?clamp((p-i+.72)/.62,0,1):1,on=o>0&&!(i<DAY.length-1&&p-i>.9);d.im.style.visibility=on?'':'hidden';if(!on||!i)return;
    if(calm){d.im.style.opacity=o>.5?1:0;return}
    if(o>=1){d.im.style.clipPath='none';return}
    const s=Math.max(W/2528,H/1696),w=2528*s,h=1696*s,px=parseFloat(d.im.style.objectPosition)/100,x=(W-w)*px+w*d.e[0],y=(H-h)/2+h*d.e[1];
    d.im.style.clipPath=`circle(${(o*o*(3-2*o)*o*Math.hypot(Math.max(x,W-x),Math.max(y,H-y))+(o>0?6:0)).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
  });
  const i=Math.min(DAY.length-2,Math.floor(p)),q=clamp((p-i-.2)/.7,0,1),m=Math.round((DAY[i].m+(DAY[i+1].m-DAY[i].m)*q)/5)*5,t=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  [...clk.children].forEach((c,k)=>{if(c.textContent!==t[k])c.textContent=t[k]});
  const n=Math.round(p+.02);if(n!==at){at=n;DAY.forEach((d,k)=>d.mo.classList.toggle('on',k===n))}
}
let ds=0;addEventListener('scroll',()=>{if(near&&!ds)ds=requestAnimationFrame(()=>{ds=0;scrub()})},{passive:true});
new IntersectionObserver(e=>{near=e[0].isIntersecting;if(near){DAY.forEach(d=>{if(!d.im.src)d.im.src=d.im.dataset.src});scrub()}},{rootMargin:'70% 0px'}).observe(day);

/* ---------- the form ---------- */
let people=2;const ppl=n=>{people=clamp(n,1,6);$('#count').textContent=people};
$('#less').onclick=()=>ppl(people-1);$('#more').onclick=()=>ppl(people+1);
const CHECK=[['#fName','#eName',v=>v.trim()?'':'Please add your name.'],['#fMail','#eMail',v=>/^\S+@\S+\.\S{2,}$/.test(v.trim())?'':'Please check your email, for example ana@mail.com.'],
  ['#fTel','#eTel',v=>{const d=v.replace(/\D/g,'').length;return $('#fText').checked&&!d?'Add a number, or untick the text message box.':d&&d<7?'This number looks too short.':''}]];
const test=([f,e,t])=>{const m=t($(f).value);$(e).textContent=m;$(f).setAttribute('aria-invalid',!!m);m?$(f).setAttribute('aria-describedby',e.slice(1)):$(f).removeAttribute('aria-describedby');return!m};
CHECK.forEach(c=>$(c[0]).addEventListener('input',()=>{if($(c[1]).textContent)test(c)}));$('#fText').addEventListener('change',()=>{if($('#eTel').textContent)test(CHECK[2])});
$('#form').addEventListener('submit',e=>{
  e.preventDefault();const bad=CHECK.filter(c=>!test(c));if(bad.length)return $(bad[0][0]).focus();
  const k=+$('#fMonth').value,mo=k?MON[k-1]:'',who=picks.length?list(picks.map(i=>say(ANIMALS[i]))):'the animals you tell us about',L=[];
  $('#thP').textContent=`Thank you, ${$('#fName').value.trim().split(/\s+/)[0]}. ${people===1?'One person':people+' people'}${mo?`, in ${mo}`:''}, for ${picks.length?'the '+who:who}. This is a sample, so nothing was sent.`;
  L.push(['In a minute',`An email with the plan${mo?' for '+mo:''} and a link to choose a time for a call.`]);
  if($('#fText').checked)L.push(['Same day','A text that asks which day is good for you.']);
  L.push(['Tomorrow','If no call is booked, a short note from the guide with two questions.'],['Day 4',`What to pack, and what the light is like${mo?' in '+mo:''}.`],['Before it fills','A message when only two of the six places are left.']);
  $('#thL').replaceChildren(...L.map(x=>{const li=mk('li');li.append(mk('b','',x[0]),mk('span','',x[1]));return li}));
  $('#form').hidden=true;$('#plan').hidden=true;$('#thanks').hidden=false;$('#ask').scrollIntoView({behavior:'auto'});$('#thH').focus({preventScroll:true});
});
$('#again').onclick=()=>{picks=[];try{sessionStorage.removeItem('tanawPicks')}catch(e){}$('#form').reset();ppl(2);update();$('#thanks').hidden=true;$('#form').hidden=false;$('#plan').hidden=false;scrollTo({top:0,behavior:calm?'auto':'smooth'});$('.logo').focus({preventScroll:true})};

/* ---------- opening film: into the eye, and the Earth is inside it ---------- */
function opening(){
  const f=mk('div','film'),v=mk('video'),h=$('#hero'),W=h.offsetWidth,H=h.offsetHeight,k=Math.max(W/1280,H/720),px=(W-1280*k)/2+1280*k*.476,py=(H-720*k)/2+720*k*.49;
  v.muted=true;v.defaultMuted=true;v.playsInline=true;v.preload='auto';v.src='a/eye.mp4';f.append(v);h.append(f);f.style.transformOrigin=px+'px '+py+'px';
  let done=false;const ev=['pointerdown','keydown','wheel','touchstart'];
  const end=()=>{
    if(done)return;done=true;clearTimeout(slow);try{sessionStorage.tanawSeen=1}catch(e){}ev.forEach(n=>removeEventListener(n,end));
    const gx=globe.offsetLeft+S/2,gy=globe.offsetTop+S/2,o={duration:1250,easing:'cubic-bezier(.55,0,.2,1)',fill:'both'},z=Math.hypot(Math.max(gx,W-gx),Math.max(gy,H-gy))/(1280*k*.066);
    root.classList.replace('intro','landing');
    globe.animate([{transform:`translate(${px-gx}px,${py-gy}px) scale(.08)`,opacity:0},{opacity:1,offset:.2},{transform:'none',opacity:1}],{...o,fill:'backwards'});
    f.animate([{transform:'none',opacity:1},{opacity:1,offset:.55},{transform:`translate(${gx-px}px,${gy-py}px) scale(${z})`,opacity:0}],o).finished.finally(()=>f.remove());
    setTimeout(()=>root.classList.remove('landing'),650);wake();
  };
  const slow=setTimeout(end,1600);ev.forEach(n=>addEventListener(n,end,{passive:true}));
  const go=()=>{const wait=()=>ready||!gl&&root.classList.contains('nogl')?end():setTimeout(wait,60);wait();setTimeout(end,1500)};              // hold the last frame until the Earth is ready
  v.addEventListener('ended',go);v.addEventListener('error',end);v.addEventListener('playing',()=>{clearTimeout(slow);setTimeout(end,3500)},{once:true});
  const p=v.play();if(p)p.catch(end);
}

try{picks=(sessionStorage.tanawPicks||'').split(',').map(id=>ANIMALS.findIndex(a=>a.id===id)).filter(i=>i>=0).slice(0,3)}catch(e){}
if(history.state&&history.state.a!=null)history.replaceState(null,'');
update();if(root.classList.contains('intro'))opening();tiny.src=ATLAS;startGL();startSky();(window.requestIdleCallback||setTimeout)(startBig);$('#first').onclick=()=>show(ANIMALS.findIndex(a=>a.id==='pheagle'));
addEventListener('resize',()=>{size();if(open>=0){park();glide()}if(near)scrub();bar()});
document.addEventListener('visibilitychange',()=>{wake();glide()});
setInterval(()=>{sun=sunAt(Date.now());if(open>=0)nowLine(open);wake()},30000);
