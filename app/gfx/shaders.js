// All GLSL. Lighting is physically based and works in linear HDR; `post` turns it into the final picture.

const NOISE = `
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm2(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*n2(p); p=p*2.03+17.1; a*=0.5; } return s; }
float fbm3(vec3 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n3(p); p=p*2.02+9.3; a*=0.5; } return s; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }`;

const SKY = `
uniform vec3 uZen,uHor,uGnd,uSunDir,uSunCol; uniform int uSkyKind; uniform float uTime;
vec3 stars(vec3 d){ vec3 c=vec3(0); for(int k=0;k<2;k++){ float s=k==0?90.0:190.0; vec3 p=d*s,i=floor(p); float r=h31(i+float(k)*31.0); if(r>0.986){ vec3 o=vec3(h31(i+3.1),h31(i+7.7),h31(i+1.9))*0.6+0.2; float q=length(fract(p)-o); float tw=0.75+0.25*sin(uTime*1.5+r*900.0); c+=mix(vec3(.75,.85,1.),vec3(1.,.86,.7),h31(i+5.0))*smoothstep(0.17,0.0,q)*tw*(k==0?1.5:0.7); } } return c; }
vec3 planet(vec3 d,vec3 back){
  vec3 pd=normalize(vec3(-0.26,-0.95,-0.34)); float R=0.53,ca=cos(R),c=dot(d,pd); float rim=acos(clamp(c,-1.0,1.0))-R;
  vec3 L=normalize(mix(vec3(0.95,-0.02,-0.2),vec3(0.62,0.78,0.1),smoothstep(0.85,2.3,uSunCol.g))); vec3 side=normalize(d-pd*c); 
  vec3 air=vec3(0.22,0.5,1.0); float day=smoothstep(-0.35,0.7,dot(normalize(side+pd*-0.2),L));
  vec3 col=back+air*exp(-max(rim,0.0)*46.0)*(0.1+0.95*day)*step(0.0,rim);
  if(rim<0.0){ float s=sin(acos(clamp(c,-1.0,1.0)))/sin(R); vec3 n=normalize(side*s-pd*sqrt(max(0.0,1.0-s*s))); float li=dot(n,L);
    float spin=uTime*0.004; vec3 q=vec3(n.x*cos(spin)+n.z*sin(spin),n.y,-n.x*sin(spin)+n.z*cos(spin));
    float land=smoothstep(0.49,0.53,fbm3(q*4.2+4.0)); float cl=smoothstep(0.46,0.78,fbm3(q*vec3(7.0,12.0,7.0)+vec3(uTime*0.004,0,0)+n3(q*5.0)*1.6));
    vec3 sea=vec3(0.012,0.06,0.17),earth=mix(vec3(0.07,0.13,0.05),vec3(0.27,0.2,0.11),n3(q*17.0)); vec3 g=mix(mix(sea,earth,land),vec3(0.75,0.8,0.86),cl*0.88);
    float lit=smoothstep(-0.12,0.35,li); vec3 night=vec3(1.0,0.62,0.25)*land*(1.0-cl)*smoothstep(0.66,0.95,n3(q*210.0))*smoothstep(0.4,0.75,n3(q*24.0))*(1.0-lit)*2.2;
    col=g*lit*1.15+night+air*pow(s,7.0)*(0.05+0.7*lit)+vec3(0.004,0.008,0.02); }
  return col; }
vec3 skyAt(vec3 d,bool fine){
  if(uSkyKind==2){ vec3 b=mix(vec3(.002,.003,.008),vec3(.012,.014,.032),fbm3(d*2.2)*0.9); if(!fine) return mix(uGnd,uZen,d.y*0.5+0.5); return planet(d,b+stars(d)); }
  float t=smoothstep(-0.04,0.75,d.y); vec3 c=mix(uHor,uZen,t);
  if(uSkyKind==1){ float s=max(dot(d,uSunDir),0.0); c+=uSunCol*(pow(s,420.0)*3.0+pow(s,9.0)*0.09); if(fine&&d.y>0.01){ vec2 p=d.xz/(d.y+0.14)*0.9+uTime*0.004; float k=smoothstep(0.46,0.82,fbm2(p*1.3)); c=mix(c,uHor*0.6+uSunCol*0.22+0.12,k*0.75*smoothstep(0.01,0.2,d.y)); } }
  return mix(c,uGnd,smoothstep(0.0,-0.32,d.y)*(uSkyKind==1?1.0:0.72)); }`;

const PLACE = `
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB;
layout(location=2) in vec4 i0; layout(location=3) in vec4 i1; layout(location=4) in vec4 i2; layout(location=5) in vec4 i3; layout(location=6) in vec4 i4;
uniform int uKind;
vec3 spin(vec4 q,vec3 v){ vec3 t=2.0*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
void place(out vec3 W,out vec3 N,out vec3 L,out vec3 LN,out vec3 H){
  if(uKind==2){
    float t=aA.x,u=1.0-t; vec3 a=i1.xyz-i0.xyz,b=i2.xyz-i1.xyz; vec3 T=normalize(u*a+t*b+vec3(1e-6,1e-5,0)); vec3 bn=cross(a,b);
    vec3 V=dot(bn,bn)>1e-9?normalize(bn):normalize(cross(T,abs(T.y)<0.9?vec3(0,1,0):vec3(1,0,0))); vec3 U=cross(V,T);
    float r=u*u*i0.w+2.0*u*t*i1.w+t*t*i2.w; N=normalize(aA.z*(aB.x*U+aB.y*V)+aA.y*T); W=u*u*i0.xyz+2.0*u*t*i1.xyz+t*t*i2.xyz+N*r;
    L=vec3(aB.x*r,t*(length(a)+length(b)),aB.y*r); LN=N; H=vec3(1);
  } else {
    H=i1.xyz; vec3 l;
    if(uKind==1){ l=aA*H; LN=normalize(aB/max(H,vec3(1e-4))); }
    else { vec3 r=vec3(i0.w,i1.w,i0.w); l=aA*(H-r)+aB*r; LN=normalize(aB/max(r,vec3(1e-4))); if(i4.z<0.5||abs(i4.z-5.0)<0.5){ float k=i4.w/max(H.y,1e-4); l.xz*=1.0+k*l.y; LN=normalize(LN-vec3(0,dot(LN.xz,l.xz)*k,0)); } }
    L=l; N=spin(i2,LN); W=i0.xyz+spin(i2,l);
  }
}`;

export const depthVS = `#version 300 es
precision highp float;${PLACE}
uniform mat4 uVP; invariant gl_Position; void main(){ vec3 W,N,L,LN,H; place(W,N,L,LN,H); gl_Position=uVP*vec4(W,1.0); }`;
export const depthFS = `#version 300 es
precision mediump float; void main(){}`;

export const preVS = `#version 300 es
precision highp float;${PLACE}
uniform mat4 uVP; invariant gl_Position; out vec3 vN; out float vZ; void main(){ vec3 W,N,L,LN,H; place(W,N,L,LN,H); vN=N; gl_Position=uVP*vec4(W,1.0); vZ=gl_Position.w; }`;
export const preFS = `#version 300 es
precision highp float; in vec3 vN; in float vZ; out vec4 o; uniform float uBack; void main(){ o=vec4(normalize(vN),max(vZ-uBack,.01)); }`;

export const mainVS = `#version 300 es
precision highp float;${PLACE}
uniform mat4 uVP,uSunM; invariant gl_Position; out vec3 vW,vN,vL,vLN; flat out vec3 vH,vC; flat out vec4 vM; flat out float vG;
void main(){ vec3 H; place(vW,vN,vL,vLN,H); vH=H; vC=i3.rgb; vG=i3.a; vM=i4; gl_Position=uVP*vec4(vW,1.0); }`;

export const mainFS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW,vN,vL,vLN; flat in vec3 vH,vC; flat in vec4 vM; flat in float vG; out vec4 o;
uniform sampler2DShadow uShadow; uniform sampler2D uShadowRaw,uAO,uRefl; uniform mat4 uSunM; uniform vec3 uEye; uniform vec2 uRes;
uniform int uPass; uniform float uZoom,uSoft,uReflect,uReflRough,uAmb,uFogNear,uFogFar; uniform vec3 uGlowCol,uSkyDif,uGndDif,uRoom;
uniform int uLamps; uniform vec4 uLampP[26]; uniform vec3 uLampC[26]; uniform sampler2D uNames; uniform float uNameRows,uNameGlow;
${NOISE}${SKY}
float shadowAt(vec3 W,vec3 N){
  vec4 q=uSunM*vec4(W+N*0.035,1.0); vec3 p=q.xyz*0.5+0.5; if(p.z>1.0||p.x<0.0||p.y<0.0||p.x>1.0||p.y>1.0) return 1.0;
  vec2 px=1.0/vec2(textureSize(uShadowRaw,0)); float a=ign(gl_FragCoord.xy)*6.2831853; int taps=uPass==1?5:18; p.z-=0.0009;
  float wide=2.0; if(uPass==0){ float s=0.0,n=0.0; for(int i=0;i<8;i++){ float r=sqrt((float(i)+0.5)/8.0)*22.0,b=float(i)*2.39996+a; float z=texture(uShadowRaw,p.xy+vec2(cos(b),sin(b))*r*px).r; if(z<p.z){ s+=z; n+=1.0; } } if(n<0.5) return 1.0; wide=clamp((p.z-s/n)*uSoft,1.3,20.0); }
  float s=0.0; for(int i=0;i<taps;i++){ float r=sqrt((float(i)+0.5)/float(taps))*wide,b=float(i)*2.39996+a; s+=texture(uShadow,vec3(p.xy+vec2(cos(b),sin(b))*r*px,p.z)); }
  vec2 e=min(p.xy,1.0-p.xy); return mix(1.0,s/float(taps),smoothstep(0.0,0.05,min(e.x,e.y))); } // fades out where the shadow picture ends
vec3 bump(vec3 N,float h,float k){ vec3 dx=dFdx(vW),dy=dFdy(vW); float hx=dFdx(h)*k,hy=dFdy(h)*k; vec3 a=cross(dy,N),b=cross(N,dx); float det=dot(dx,a); vec3 g=sign(det)*(hx*a+hy*b); vec3 r=abs(det)*N-g; float q=dot(r,r); return q>1e-24?r*inversesqrt(q):N; }
vec3 lobe(vec3 N,vec3 V,vec3 L,vec3 base,vec3 F0,float a,float wrap){
  float nl=max((dot(N,L)+wrap)/(1.0+wrap),0.0); if(nl<=0.0) return vec3(0); vec3 H=normalize(L+V); float nh=max(dot(N,H),0.0),nv=max(dot(N,V),1e-3),vh=max(dot(V,H),0.0),a2=a*a;
  float d=nh*nh*(a2-1.0)+1.0; float D=a2/(3.14159*d*d); float G=0.5/(nl*sqrt(nv*nv*(1.0-a2)+a2)+nv*sqrt(nl*nl*(1.0-a2)+a2)+1e-4); vec3 F=F0+(1.0-F0)*pow(1.0-vh,5.0);
  return (base*(1.0-F)/3.14159+min(D*G,40.0)*F)*nl; }
vec3 envAt(vec3 r,float rough){ float k=0.08+rough*0.6; vec3 up=mix(uHor,uZen,smoothstep(0.0,1.0,r.y)); vec3 c=mix(uGndDif*1.2,up,smoothstep(-k,k,r.y));
  vec3 q=abs(r-normalize(vec3(-0.8,0.45,0.3))); float box=smoothstep(0.42+rough*0.6,0.3-rough*0.3,max(max(q.x,q.y*1.3),q.z)); return mix(c,uRoom,0.35)+uGlowCol*box*(1.0-rough*0.65); }
// the name along the front edge of a carpet. par: which name, and .5 if the desk faces the other way
vec4 woven(float par){ float s=fract(par)>.25?-1.:1.,id=floor(par)-1.; vec2 k=vec2(s*vL.z,-s*vL.x)*(1.72/vH.x); vec2 t=vec2(k.x/2.9+.5,(k.y-1.115)/.4814); vec4 c=texture(uNames,vec2((mod(id,2.)+t.x)*.5,(floor(id*.5)+t.y)/uNameRows)); return min(t.x,t.y)<0.||max(t.x,t.y)>1.?vec4(0):vec4(c.a>.004?pow(c.rgb/c.a,vec3(2.2)):vec3(0),c.a); }
float line(float x,float w){ return smoothstep(w,w*0.4,abs(x)); }
// what is on a monitor. uv: 0..1, kind: which app
vec3 screen(vec2 uv,int kind,float seed,vec3 tint){
  vec3 bg=vec3(.010,.014,.026),c=bg; float t=uTime;
  if(kind==0) return vec3(0.003);
  if(kind==1){ // code editor
    c=mix(vec3(.006,.009,.018),bg,step(.17,uv.x)); if(uv.y>.93) c=vec3(.02,.027,.045);
    if(uv.x<.17){ float r=floor(uv.y*20.0),f=fract(uv.y*20.0); c+=vec3(.10,.13,.19)*step(.03+.02*mod(r,3.0),uv.x)*step(uv.x,.05+.09*h11(r+seed))*step(.35,f)*step(f,.62)*step(uv.y,.9); }
    else if(uv.y<.92){ float n=22.0,head=t*1.1+seed*40.0,row=floor(uv.y*n-0.0)+0.0; float ln=floor(head)-row+ -0.0; float f=fract(uv.y*n); float id=ln; float ind=.215+.035*floor(h11(id*1.7+seed)*4.0); float x=uv.x; float typed=row<1.0?fract(head):1.0;
      float end=ind; vec3 ink=vec3(0); for(int k=0;k<4;k++){ float w=.03+.11*h11(id*3.1+float(k)*7.3+seed); float a=step(end,x)*step(x,min(end+w,mix(ind,.93,typed))); float hu=h11(id+float(k)*2.7+seed*3.0); ink+=a*(hu<.3?vec3(.32,.62,1.):hu<.5?vec3(.95,.55,.35):hu<.72?vec3(.45,.9,.62):hu<.86?vec3(.8,.6,1.):vec3(.75,.8,.9)); end+=w+.012; if(h11(id*5.3+float(k)+seed)>.78) break; }
      c+=ink*.85*step(.3,f)*step(f,.66)*step(.12,h11(id*9.1+seed)); c+=vec3(.12,.15,.2)*step(.18,x)*step(x,.2)*step(.34,f)*step(f,.6); if(row<1.0) c+=vec3(.02,.026,.04)+vec3(.9)*step(abs(x-mix(ind,min(end,.93),typed)),.004)*step(.2,f)*step(f,.8)*step(.5,fract(t*1.2)); }
  } else if(kind==2){ // terminal
    c=vec3(.004,.007,.008); float n=17.0,head=floor(t*2.6+seed*30.0),row=floor(uv.y*n),f=fract(uv.y*n),id=head-row; float r=h11(id*2.3+seed); float len=.1+.75*h11(id*1.3+seed*2.0); vec3 ink=r<.18?vec3(.25,.95,.6):r<.26?vec3(1.,.75,.3):vec3(.55,.62,.66);
    c+=ink*.8*step(.04,uv.x)*step(uv.x,.04+len)*step(.28,f)*step(f,.66)*step(.22,h21(vec2(floor(uv.x*46.0),id))); if(row<1.0) c+=vec3(.25,.95,.6)*step(.04,uv.x)*step(uv.x,.06)*step(.5,fract(t))*step(.2,f)*step(f,.8);
  } else if(kind==3){ // web page
    c=vec3(.62,.66,.72); if(uv.y>.9) c=vec3(.16,.19,.26)+vec3(.35)*step(.2,uv.x)*step(uv.x,.8)*step(.93,uv.y)*step(uv.y,.97); else { float y=uv.y+mod(t*.05+seed,1.0)*0.0; float s=fract(-y*1.25+t*.06+seed); if(s<.34) c=mix(tint*.8+.08,vec3(.7,.75,.85),smoothstep(0.,1.,uv.x))*step(.08,uv.x)*step(uv.x,.92)+vec3(.62)*(1.-step(.08,uv.x)*step(uv.x,.92)); else { float r=floor(s*24.0); c=mix(c,vec3(.22,.25,.33),step(.08,uv.x)*step(uv.x,.35+.5*h11(r+seed))*step(.4,fract(s*24.0))*step(fract(s*24.0),.7)); } }
  } else if(kind==4){ // reading: two columns, additions and removals
    float n=20.0,row=floor(uv.y*n+t*.5),f=fract(uv.y*n+t*.5); float side=step(.5,uv.x); float x=fract(uv.x*2.0); float r=h11(row*1.9+seed); vec3 band=r<.2?mix(vec3(.12,.014,.014),vec3(.01,.09,.04),side):bg; c=band+vec3(.42,.47,.56)*step(.12,x)*step(x,.16+.7*h11(row*3.3+side*8.0+seed))*step(.34,f)*step(f,.62)*(r<.2?1.5:.8); c+=vec3(.05)*line(uv.x-.5,.004);
  } else if(kind==5){ // a question for you
    vec2 p=uv-.5; float card=step(abs(p.x),.36)*step(abs(p.y),.3); float pulse=.8+.2*sin(t*3.5); c=mix(tint*.16,vec3(.035,.03,.025),card); c+=tint*card*step(abs(p.y-.12),.035)*step(abs(p.x+.04),.24)+vec3(.35)*card*step(abs(p.y-.01),.02)*step(abs(p.x+.07),.21); c+=card*step(abs(p.y+.17),.055)*(tint*1.7*pulse*step(abs(p.x+.13),.12)+vec3(.14)*step(abs(p.x-.15),.12)); c+=tint*.5*(1.-card)*smoothstep(.12,0.,abs(max(abs(p.x)/.36,abs(p.y)/.3)-1.05))*pulse;
  } else if(kind==6){ // lead: dashboard
    c=vec3(.012,.018,.032); vec2 g=fract(uv*vec2(3.,2.)); vec2 id=floor(uv*vec2(3.,2.)); float in_=step(.07,g.x)*step(g.x,.93)*step(.09,g.y)*step(g.y,.91); c+=vec3(.018,.026,.045)*in_; float b=h21(id+seed); if(b<.5){ float k=floor(g.x*9.); float h=.15+.6*h11(k+id.x*7.+id.y*13.+floor(t*.25)); c+=in_*step(.14,g.x)*step(g.x,.88)*step(.16,g.y)*step(g.y,.16+h*.75)*step(.25,fract(g.x*9.))*mix(vec3(.2,.6,1.),vec3(.3,.95,.65),b*2.); } else { float y=.5+.2*sin(g.x*7.+t*.6+id.x*2.)+.09*sin(g.x*17.-t); c+=in_*line(g.y-y,.035)*vec3(1.,.72,.3)+in_*step(g.y,y)*vec3(.12,.08,.02); }
  } else if(kind==7){ vec2 p=(uv-vec2(.5+.25*sin(t*.23+seed*9.),.5+.24*cos(t*.31+seed*5.)))*vec2(1.6,1.); c=vec3(.003,.004,.008)+tint*.35*smoothstep(.09,.085,length(p))*smoothstep(.055,.06,length(p));  // asleep
  } else if(kind==8){ c=vec3(.05,.005,.006); vec2 p=uv-.5; p.x*=1.6; float a=min(abs(p.x-p.y),abs(p.x+p.y)); c+=tint*1.3*step(a,.035)*step(max(abs(p.x),abs(p.y)),.17); c+=tint*.25*step(abs(uv.y-.2),.016)*step(abs(uv.x-.5),.24); }
  return c*(1.0+.06*sin(uv.y*700.0)); }
// eyes on the face plate. mood: 0 calm 1 happy 2 focused 3 asking 4 asleep 5 stopped 6 pleased
vec3 face(vec2 p,int mood,float open,float look,vec3 tint){
  p.x-=look*.028; float v=0.0; for(int k=0;k<2;k++){ float s=k==0?-1.0:1.0; vec2 q=p-vec2(s*.072,.004); float d;
    if(mood==1||mood==6){ q.y+=.012; d=abs(length(q*vec2(1.,1.15))-.032)-.0085; d=max(d,-q.y-.002); }
    else if(mood==4){ q.y-=.004; d=abs(length(q*vec2(1.,1.2))-.03)-.0062; d=max(d,q.y+.004); }
    else if(mood==5){ d=min(abs(q.x-q.y),abs(q.x+q.y))*.7-.0062; d=max(d,max(abs(q.x),abs(q.y))-.026); }
    else { vec2 h=vec2(.0215,mood==3?.044:.035); if(mood==2) h.y*=.74; h.y*=max(open,.1); h.x=mix(.027,h.x,open); vec2 e=abs(q)-h+.018*min(1.,open+.2); float r=.018*min(1.,open+.2); d=length(max(e,0.0))+min(max(e.x,e.y),0.0)-r; if(mood==2) d=max(d,(q.y+q.x*s*.3)-.0165); }
    v+=smoothstep(.0035,-.0025,d)+.22*exp(-max(d,0.0)*70.0); }
  if(mood==1||mood==6){ vec2 q=p-vec2(0,-.045); float d=abs(length(q*vec2(1.,1.25))-.024)-.0045; d=max(d,q.y+.006); v+=smoothstep(.003,-.002,d)*.85; }
  return tint*v*(.92+.08*sin(p.y*900.0)); }
void main(){
  if(uPass==1&&vW.y<0.006) discard;
  vec3 N=vN/max(length(vN),1e-4),V=normalize(uEye-vW),base=vC,emit=vec3(0); float rough=vM.x,metal=vM.y,wrap=0.0,F=0.04,dist=length(uEye-vW)*uZoom; int mat=int(vM.z+0.5); float par=vM.w,refl=0.0,ao=1.0,fine=clamp(1.7-dist/30.0,0.0,1.0);
  if((!gl_FrontFacing&&(mat==16||mat==5))||(uPass==2&&dot(N,V)<0.)) N=-N;
  if(mat==1){ if(vLN.z<-0.6){ vec2 uv=vL.xy/vH.xy; if(max(abs(uv.x),abs(uv.y))<.965){ uv=uv*.5+.5; uv.x=1.-uv.x; emit=screen(uv,int(floor(par)),fract(par),vC)*vG; base=vec3(.004); rough=.16; } else { base=vec3(.012); rough=.35; } } else { base=vec3(.03,.033,.04); rough=.38; metal=.5; } }
  else if(mat==2){ float w=.21; float col=floor(vW.x/w); float z=vW.z/2.3+h11(col)*7.; float id=h11(col*3.7+floor(z)*9.1); vec2 g=vec2(vW.x*9.+id*40.,vW.z*.85+id*13.); float gr=fbm2(vec2(g.x*2.4,g.y*.9+fbm2(g*.4)*1.5)); base*=.72+.36*id+.34*(gr-.5); base=mix(base,base*vec3(1.06,.93,.8),h11(id*77.)); vec2 e=vec2(fract(vW.x/w),fract(z)); float gap=smoothstep(0.,.03,e.x)*smoothstep(1.,.97,e.x)*smoothstep(0.,.004,e.y); base*=mix(1.,mix(.3,1.,gap),fine); rough=.42+.22*gr; N=bump(N,gap*.6+gr*.12,.0035*fine); refl=1.; }
  else if(mat==3){ if(vLN.z>.05){ emit=face(vL.xy/max(vH.x/.185,.01),int(floor(par)),fract(par)*1.02,vG,vC)*2.6; } base=vec3(.006,.008,.014); rough=.07; F=.06; }
  else if(mat==4){ vec3 p=vL*vec3(1.,1.,1.)+par*7.; float gr=fbm2(vec2(p.x*2.2+fbm2(p.xz*2.)*.8,(p.z+p.y)*26.)); base*=.78+.44*gr; rough=.46+.12*gr; N=bump(N,gr,.0012*fine); }
  else if(mat==5){ vec2 p=(abs(vLN.y)>.6?vL.xz:abs(vLN.x)>.6?vL.zy:vL.xy)*210.; float k=clamp(1.4-dist/7.,0.,1.)*clamp(1.6-fwidth(p.x)*.9,0.,1.); float w=sin(p.x)*sin(p.y); base*=1.+.07*w*k; N=bump(N,w,.0005*k); base*=.93+.14*n3(vL*9.); base+=vC*.32*pow(1.-max(dot(N,V),0.),3.); wrap=.18; }
  else if(mat==6){ float k=clamp(1.6-dist/16.,0.,1.); float f=n2(vW.xz*120.); if(par>.5){ vec4 w=woven(par); base=mix(base,w.rgb,w.a*.94); f+=w.a*.35; } base*=.86+.28*mix(.5,f,k); base*=.95+.1*n2(vW.xz*3.); N=bump(N,f,.005*k); vec2 e=vH.xz-abs(vL.xz); float edge=min(e.x,e.y); base=mix(base,base*.62,smoothstep(.012,.0,abs(edge-.085))); wrap=.2; }
  else if(mat==7){ float f=fbm2((abs(N.y)>.6?vW.xz:abs(N.x)>.6?vW.zy:vW.xy)*3.); base*=.93+.14*f; N=bump(N,fbm2(vW.xz*14.+vW.yy*17.),.002*fine); }
  else if(mat==8){ vec2 p=abs(vLN.x)>.6?vW.zy:vW.xy; p*=vec2(1./.235,1./.082); float r=floor(p.y); p.x+=.5*mod(r,2.); vec2 id=vec2(floor(p.x),r),f=fract(p); float m=smoothstep(0.,.045,f.x)*smoothstep(1.,.955,f.x)*smoothstep(0.,.12,f.y)*smoothstep(1.,.88,f.y); float k=h21(id); vec3 b=base*(.82+.34*k)*(.85+.3*fbm2(vW.xy*24.+vW.zz*21.)); b=mix(b,b*vec3(.74,.72,.76),step(.9,h21(id+7.))); base=mix(vec3(.38,.36,.33)*.75,b,mix(.86,m,fine)); rough=.86; N=bump(N,m*.8+.3*fbm2(p*5.),.007*fine); ao*=mix(1.,.75+.25*m,fine); }
  else if(mat==9){ float a=fbm2(vW.xz*.22),b=fbm2(vW.xz*vec2(3.1,2.7)),c2=n2(vW.xz*vec2(31.,27.))*.6+n2(vW.xz*vec2(71.,83.))*.4; float mow=smoothstep(-.25,.25,sin((vW.x*.8+vW.z*.6)*2.1)); base*=(.74+.42*a)*(.86+.28*b)*(.93+.14*mow); base*=1.+(c2-.5)*.55*fine; base=mix(base,base*vec3(1.25,1.08,.7),smoothstep(.52,.72,fbm2(vW.xz*.13+9.))*.6); N=bump(N,c2,.012*fine); rough=.95; wrap=.3; }
  else if(mat==10){ vec2 p=vW.xz*.92; vec2 s=vec2(1.,1.7320508); vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 id=p-g; float d=max(abs(g.x),dot(abs(g),normalize(s))); float gap=smoothstep(.5,.485,d); float k=h21(floor(id*3.)); base*=(.8+.28*k)*mix(1.,mix(.12,1.,gap),max(fine,.65)); rough=.2+.2*k; metal=.0; N=bump(N,gap,.006*fine); refl=1.; float lit=step(.975,k)*smoothstep(.3,.28,d); emit=vC*0.+uGlowCol*lit*.0; }
  else if(mat==11){ vec2 p=vW.xz; vec2 g=abs(fract(p/1.2)-.5)*1.2; float gap=smoothstep(.0,.012,min(.6-g.x,.6-g.y)); base*=(.88+.24*h21(floor(p/1.2)))*mix(1.,mix(.4,1.,gap),fine); rough=.16+.1*n2(p*1.7); refl=1.; }
  else if(mat==12){ vec3 d=normalize(vW-uEye); float s=uPass==1?1.:shadowAt(vW,vec3(0,1,0)); o=vec4(skyAt(d,false)*mix(1.,.62+.38*s,1.)*mix(texture(uAO,gl_FragCoord.xy/uRes).r,1.,.35),1.); return; }
  else if(mat==13){ vec2 p=vW.xz/vec2(1.05,.7); p.x+=.5*mod(floor(p.y),2.); vec2 f=fract(p); float gap=smoothstep(0.,.03,f.x)*smoothstep(1.,.97,f.x)*smoothstep(0.,.045,f.y)*smoothstep(1.,.955,f.y); float k=h21(floor(p)); float t=fbm2(vW.xz*5.); base*=(.78+.3*k)*(.82+.36*t); base=mix(vec3(.10,.13,.05),base,mix(.95,gap,fine)); rough=.8; N=bump(N,gap+.4*t,.006*fine); refl=.15; }
  else if(mat==14){ float t=uTime; float h=n2(vW.xz*2.6+t*.35)+.6*n2(vW.xz*5.3-t*.5); N=bump(vec3(0,1,0),h,.03); base=vC*(.6+.3*h); rough=.05; F=.03; }
  else if(mat==15){ vec2 p=vL.xz/vH.xz*vec2(7.,2.5); vec2 f=fract(p); float k=step(.1,f.x)*step(f.x,.9)*step(.14,f.y)*step(f.y,.86)*step(.5,vLN.y); base*=mix(.35,1.,k); N=bump(N,k,.002*fine); }
  else if(mat==16){ float k=n3(vL*14.+par)*.55+n3(vL*47.+par)*.45; base*=.45+1.05*k; N=bump(N,k,.03*fine); wrap=.45; rough=.62; base*=.72+.4*clamp(vL.y/max(vH.y,.01)*.5+.5,0.,1.); }
  else if(mat==19){ if(par>.5){ vec4 w=woven(par); base=mix(base,w.rgb,w.a); emit=w.rgb*w.a*uNameGlow; } }
  else if(mat==17){ emit=vC*vG; base=vC*.2; }
  else if(mat==18){ float a=atan(vL.x,vL.z); base*=.75+.4*fbm2(vec2(a*5.,vL.y*2.4)); N=bump(N,fbm2(vec2(a*9.,vL.y*5.)),.02*fine); rough=.9; }
  if(mat!=1&&mat!=3&&mat!=17) emit+=vC*vG;
  float A=max(rough*rough,.004); vec3 F0=mix(vec3(F),base,metal),dif=base*(1.0-metal);
  vec2 suv=gl_FragCoord.xy/uRes; if(uPass==0) ao*=texture(uAO,suv).r;
  vec3 c=vec3(0); float nl=dot(N,uSunDir); if(nl>-wrap&&dot(uSunCol,vec3(1))>.001) c+=lobe(N,V,uSunDir,dif,F0,A,wrap)*uSunCol*3.14159*shadowAt(vW,normalize(vN))*mix(1.,ao,.25);
  for(int i=0;i<uLamps;i++){ vec3 l=uLampP[i].xyz-vW; float d2=dot(l,l),R=uLampP[i].w; if(d2>R*R) continue; float f=1.-d2/(R*R); c+=lobe(N,V,l/sqrt(d2),dif,F0,max(A,.02),wrap)*uLampC[i]*3.14159*f*f/(1.+d2)*mix(1.,ao,.6); }
  vec3 amb=mix(uGndDif,uSkyDif,N.y*.5+.5)+uRoom*.35; c+=dif*amb*uAmb*ao;
  float nv=max(dot(N,V),0.); vec4 r4=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a004=min(r4.x*r4.x,exp2(-9.28*nv))*r4.x+r4.y; vec2 ab=vec2(-1.04,1.04)*a004+r4.zw; vec3 S=F0*ab.x+ab.y;
  vec3 R=reflect(-V,N); vec3 env=envAt(R,rough)*uAmb; float so=clamp(pow(nv+ao,exp2(-14.*rough-1.))-1.+ao,0.,1.);
  if(uPass==0&&refl>0.&&uReflect>0.&&vN.y>.9){ vec2 off=N.xz*.09; vec3 m=textureLod(uRefl,suv+off,clamp((rough*1.25+uReflRough)*6.,0.,6.5)).rgb; float fr=mix(uReflect,1.,pow(1.-nv,4.))*refl; c+=m*(S*.9+fr*.32)*fr; env*=1.-fr*.8; }
  c+=env*S*so+emit;
  if(uFogFar>0.){ float f=smoothstep(uFogNear,uFogFar,length(vW.xz)); c=mix(c,skyAt(normalize(vec3((vW-uEye).x,min((vW-uEye).y*.12,0.),(vW-uEye).z)),false),f); }
  o=vec4(min(max(c,vec3(0.)),vec3(24.)),1.0);
  if(uPass==2){ float fr=.04+.96*pow(1.-nv,5.); vec3 e=envAt(R,.05)*uAmb; vec3 l=vec3(0); if(nl>0.) l=lobe(N,V,uSunDir,vec3(0),vec3(.04),.01,0.)*uSunCol; o=vec4(e*fr*1.4+l+vC*(vG+par*.08),clamp(par+fr*.6,0.,1.)); }
}`;

const TRI = `#version 300 es
precision highp float; out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.0-1.0,uFar,1.0); }`;
export const fullVS = TRI.replace('uFar', '0.0'), farVS = TRI.replace('uFar', '1.0');

export const skyFS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform vec3 uRight,uUp,uFwd; uniform vec2 uTan; uniform int uFine;
${NOISE}${SKY}
void main(){ vec2 p=uv*2.0-1.0; o=vec4(skyAt(normalize(uFwd+uRight*p.x*uTan.x+uUp*p.y*uTan.y),uFine==1),1.0); }`;

export const aoFS = `#version 300 es
precision highp float; in vec2 uv; out float o; uniform sampler2D uPre; uniform vec2 uTan,uRes; uniform vec3 uRight,uUp,uFwd; uniform float uRad,uBack;
vec3 at(vec2 t,float z){ z+=uBack; vec2 p=(t*2.-1.)*uTan*z; return uRight*p.x+uUp*p.y+uFwd*z; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715)))); }
void main(){ vec4 g=texture(uPre,uv); if(g.w<=0.){ o=1.; return; } vec3 P=at(uv,g.w),N=normalize(g.xyz); float gz=(g.w+uBack)*uTan.y,r0=uRad/(gz*2.); r0=min(r0,.16); float a=ign(gl_FragCoord.xy)*6.2831853,s=0.,far=0.;
  for(int i=0;i<16;i++){ float k=(float(i)+.5)/16.; float r=r0*k*k+1.5/uRes.y; float b=float(i)*2.39996+a; vec2 t=uv+vec2(cos(b)*uTan.y/uTan.x,sin(b))*r; vec4 q=texture(uPre,t); if(q.w<=0.) continue; vec3 v=at(t,q.w)-P; float d=dot(v,v); float n=dot(v,N)-.012-.0052*gz; s+=max(n,0.)/(d+.02)*max(0.,1.-d/(uRad*uRad))*(.35+k); }
  o=pow(clamp(1.-s*.15,0.,1.),1.35); }`;
export const blurFS = `#version 300 es
precision highp float; in vec2 uv; out float o; uniform sampler2D uTex,uPre; uniform vec2 uDir;
void main(){ float z=texture(uPre,uv).w,s=0.,w=0.; for(int i=-3;i<=3;i++){ vec2 t=uv+uDir*float(i); float d=texture(uPre,t).w; float k=exp(-float(i*i)*.12)*max(0.,1.-abs(d-z)*3.); s+=texture(uTex,t).r*k; w+=k; } o=w>0.?s/w:texture(uTex,uv).r; }`;

export const downFS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform int uFirst;
vec3 g(vec2 d){ return min(texture(uTex,uv+d*uPx).rgb,vec3(24.)); }
void main(){ vec3 a=(g(vec2(-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1)))*.125,b=(g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,2))+g(vec2(0,-2)))*.0625,c=(g(vec2(-2))+g(vec2(2,-2))+g(vec2(-2,2))+g(vec2(2)))*.03125; vec3 s=a+b+c+g(vec2(0))*.125;
  if(uFirst==1){ float l=max(s.r,max(s.g,s.b)); s*=max(l-1.15,0.)/max(l,1e-4); s/=1.+l*.05; } o=vec4(s,1.); }`;
export const upFS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec3 s=texture(uTex,uv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.); s+=texture(uTex,uv+d*uPx).rgb; s+=2.*texture(uTex,uv+(i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1))*uPx).rgb; } o=vec4(s/16.,1.); }`;

// thin-lens blur for close-ups; only runs when the camera asks for it
export const lensFS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex,uPre; uniform vec2 uPx; uniform float uFocus,uAperture;
float coc(float z){ if(z<=0.) z=120.; return clamp(abs(z-uFocus)/z*uAperture,0.,11.); }
void main(){ float z=texture(uPre,uv).w,c=coc(z); vec3 s=texture(uTex,uv).rgb; float w=1.; for(int i=1;i<30;i++){ float r=sqrt(float(i)/30.)*11.,b=float(i)*2.39996; vec2 t=uv+vec2(cos(b),sin(b))*r*uPx; float q=texture(uPre,t).w,k=coc(q); if(q>z&&q>0.) k=min(k,c*1.6); float m=smoothstep(r-1.,r+1.,k); s+=min(texture(uTex,t).rgb,vec3(12.))*m; w+=m; } o=vec4(s/w,1.); }`;

export const postFS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex,uBloom; uniform float uExposure,uGlow,uSat,uVig,uCon; uniform vec3 uTint;
vec3 neutral(vec3 c){ float s=.8-.04,d=.15,x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04; c-=f; float p=max(c.r,max(c.g,c.b)); if(p<s) return c; float k=1.-s,n=1.-k*k/(p+k-s); c*=n/p; float g=1.-1./(d*(p-n)+1.); return mix(c,vec3(n),g); }
void main(){ vec3 c=texture(uTex,uv).rgb+texture(uBloom,uv).rgb*uGlow; vec2 q=uv-.5; c*=1.-uVig*smoothstep(.25,1.05,length(q)*1.35); c=neutral(c*uExposure*uTint);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,uSat),0.); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),uCon); o=vec4(c+(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.,1.); }`;

export const panelVS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uAt,uX,uY; uniform vec4 uUV; out vec2 uv; out vec3 vW;
void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1); uv=uUV.xy+vec2(p.x,1.-p.y)*uUV.zw; vW=uAt+uX*(p.x-.5)+uY*(p.y-.5); gl_Position=uVP*vec4(vW,1.); }`;
export const panelFS = `#version 300 es
precision highp float; in vec2 uv; in vec3 vW; out vec4 o; uniform sampler2D uTex; uniform float uGain; uniform int uPass;
void main(){ if(uPass==1&&vW.y<.01) discard; vec4 t=texture(uTex,uv); if(t.a<.004) discard; vec3 c=pow(t.rgb/max(t.a,.001),vec3(2.2))*uGain; o=vec4(c*t.a,t.a); }`;
