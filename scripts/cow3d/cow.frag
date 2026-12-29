#version 300 es
precision highp float;
out vec4 O; uniform vec2 R; uniform float T, HAT, CLIP, ZOOM; uniform vec3 POSE; uniform vec2 LOOK, TIP; uniform float BLINK, BREATH, EAR, CY;
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
float tor(vec3 p,float a,float b){return length(vec2(length(p.xz)-a,p.y))-b;}
float hash(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 headP(vec3 p){p-=vec3(0.,-.62+BREATH*.02,-.05);p.xy*=rot(POSE.z);p.yz*=rot(POSE.x);p.xz*=rot(POSE.y);p+=vec3(0.,-.62,0.);return p;}
// vật liệu: 1 da bò, 2 mõm, 3 mắt, 4 trong tai, 5 sừng, 6 mũ, 7 lông trắng, 8 khăn, 9 móng, 10 mũi miệng
vec2 U(vec2 a,float d,float m){return d<a.x?vec2(d,m):a;}
vec2 map(vec3 p){
  vec3 h=headP(p),s=vec3(abs(h.x),h.yz);
  float d=ell(h-vec3(0.,.02,0.),vec3(1.08,.93,.9));
  d=smin(d,ell(h-vec3(0.,-.36,.16),vec3(.86,.6,.74)),.22);
  vec2 r=vec2(d,1.);
  // tai
  vec3 e=s-vec3(.93,.3,-.08);e.xy*=rot(-.12+EAR*(h.x>0.?1.:.35));e.yz*=rot(.25);
  float ear=ell(e-vec3(.36,0.,0.),vec3(.46,.235,.12));
  float inner=ell(e-vec3(.38,-.01,.1),vec3(.33,.15,.075));
  ear=smax(ear,-ell(e-vec3(.4,0.,.17),vec3(.36,.17,.1)),.05);
  float dd=smin(r.x,ear,.09); r=vec2(dd,1.); r=U(r,ell(e-vec3(.38,0.,.045),vec3(.34,.165,.04)),4.);
  // sừng
  vec3 q=s-vec3(.5,.8,-.02);float hn=cap(q,vec3(0.),vec3(.13,.24,.02),.135,.07);if(hn<r.x)r=vec2(smin(hn,r.x,.03),5.);
  // mõm
  float mz=ell(h-vec3(0.,-.42,.66),vec3(.64,.4,.4));
  mz=smax(mz,-ell(s-vec3(.23,-.3,1.06),vec3(.062,.085,.09)),.035);
  r=vec2(smin(r.x,mz,.045),mz<r.x?2.:r.y);
  // mắt
  vec3 ey=s-vec3(.42,.1,.795);ey.xz*=rot(.42);ey.yz*=rot(-.1);
  r=U(r,ell(ey,vec3(.145,.2,.075)),3.);
  if(HAT>.5){
    vec3 k=h-vec3(0.,.66,-.06);k.yz*=rot(-.16);
    float br=length(vec2(length(k.xz/vec2(1.,.93))-.74,k.y))-.165; vec3 np=k*9.;
    if(br<.2){br-=.035*noise(np)+.018*noise(np*2.3)-.02;br*=.8;}
    float H=ell(k-vec3(0.,.08,0.),vec3(.74,.62,.69));
    H=smin(H,cap(k,vec3(.02,.5,0.),vec3(.32,.92,.02),.42,.27),.2);
    H=smin(H,cap(k,vec3(.32,.92,.02),vec3(.83,.86,.1)+vec3(TIP*.5,0.),.26,.17),.16);
    H=smin(H,cap(k,vec3(.83,.86,.1)+vec3(TIP*.5,0.),vec3(1.06,.5,.18)+vec3(TIP,0.),.17,.11),.12);
    H+=.012*sin(k.x*13.+k.y*9.)*smoothstep(.3,.8,k.y);
    H=max(H,-k.y-.02); r=U(r,H*.85,6.); r=U(r,br,7.);
    vec3 o=k-vec3(1.1,.34,.2)-vec3(TIP*1.25,0.);float pm=length(o)-.2;if(pm<.2){pm-=.045*noise(o*11.)+.02*noise(o*24.)-.025;pm*=.8;} r=U(r,pm,7.);
  }
  // thân
  float b=ell(p-vec3(0.,-1.55,-.12),vec3(.74+BREATH*.012,.82,.62)); b=smin(b,ell(vec3(abs(p.x),p.yz)-vec3(.6,-1.4,.12),vec3(.2,.36,.24)),.18);
  if(CLIP>-9.)b=max(b,CLIP-p.y); r=U(r,b,1.);
  if(HAT>.5){
    vec3 k=p-vec3(0.,-.98,.02);k.yz*=rot(.12);float a=atan(k.x,k.z);
    float sc=length(vec2(length(k.xz/vec2(1.,.9))-.62,k.y*.85))-.17; sc-=.012*sin(a*34.+k.y*18.);
    vec3 t=p-vec3(.34,-1.26,.66);t.xy*=rot(-.16);t.yz*=rot(-.12);vec3 bx=abs(t)-vec3(.12,.24,.035);float tl=length(max(bx,0.))+min(max(bx.x,max(bx.y,bx.z)),0.)-.045;tl-=.008*sin(t.y*46.);
    if(CLIP>-9.)tl=max(tl,CLIP-p.y+.02); r=U(r,min(sc,tl)*.85,8.);
  }
  // móng đặt trên gờ
  if(CLIP>-9.){vec3 g=vec3(abs(p.x),p.yz)-vec3(.62,CLIP+.06,.66);float hf=ell(g,vec3(.2,.17,.2));hf=smin(hf,cap(g,vec3(0.,.02,-.05),vec3(-.02,.18,-.4),.16,.19),.08);
    float w=smax(hf,-(g.y+.03),.02),v=hf; r=U(r,v,g.y<-.0?9.:1.);}
  return r;}
vec3 nor(vec3 p){vec2 e=vec2(.0015,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float shadow(vec3 o,vec3 d){float r=1.,t=.04;for(int i=0;i<26;i++){float h=map(o+d*t).x;r=min(r,7.*h/t);t+=clamp(h,.03,.2);if(r<.01||t>3.2)break;}r=clamp(r,0.,1.);return r*r*(3.-2.*r);}
float ao(vec3 p,vec3 n){float a=0.,s=1.;for(int i=1;i<6;i++){float h=.07*float(i);a+=(h-map(p+n*h).x)*s;s*=.72;}return clamp(1.-1.05*a,0.,1.);}
float blob(vec3 p,vec3 c,vec3 r){return length((p-c)/r);}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*R)/R.y*ZOOM; vec3 ro=vec3(uv*.55+vec2(0.,CY),9.),rd=normalize(vec3(uv*.45,-6.));
  ro=vec3(0.,CY+.25,9.);rd=normalize(vec3(uv,-9.)+vec3(0.,-.25,0.));
  float t=6.4;vec2 h;bool hit=false;for(int i=0;i<110;i++){h=map(ro+rd*t);if(h.x<.0012){hit=true;break;}t+=h.x*.9;if(t>11.8)break;}
  if(!hit){O=vec4(0.);return;}
  vec3 p=ro+rd*t,n=nor(p),v=-rd,hp=headP(p);float m=h.y;
  vec3 white=vec3(.95,.93,.91),dark=vec3(.045,.033,.032),c=white;float gl=.22,sss=.5;vec3 sc=vec3(1.,.62,.55);
  float lid=0.;if(m>2.5&&m<3.5){vec2 g=vec2(abs(hp.x)-.42,hp.y-.1)/vec2(.145,.2);float y=g.y-.35*g.x*g.x,L0=mix(1.4,-.62,BLINK);lid=smoothstep(L0-.02,L0+.06,y);if(lid>.5&&y>L0+.17)m=1.;}
  if(m<1.5){
    float w=.09*(noise(hp*3.1)-.5),k=min(blob(hp,vec3(-.66,.42,.42),vec3(.56,.62,.62)),blob(hp,vec3(.95,.62,-.35),vec3(.5,.55,.6)))+w;
    if(hp.y<-.75||p.y<-1.02)k=min(blob(p,vec3(.52,-1.42,.45),vec3(.34,.3,.4)),blob(p,vec3(-.75,-1.75,.1),vec3(.4,.4,.5)))+w;
    if(hp.x<-.95&&hp.y>.05)k=0.; c=mix(dark,white,smoothstep(.985,1.015,k));
    // má hồng
    c=mix(c,vec3(1.,.55,.56),.55*exp(-9.*pow(length((vec3(abs(hp.x),hp.yz)-vec3(.7,-.17,.66))/vec3(1.,.75,1.)),2.))*step(.5,c.r));
  }else if(m<2.5){c=vec3(.98,.62,.63);sss=.8;vec3 a=vec3(abs(hp.x),hp.yz);c=mix(vec3(.42,.12,.16),c,smoothstep(.75,1.15,blob(a,vec3(.23,-.3,1.04),vec3(.066,.088,.1))));
    vec2 q=hp.xy-vec2(0.,-.4);float an=clamp(atan(q.x,-q.y),-.95,.95);c=mix(vec3(.4,.12,.16),c,smoothstep(.014,.03,length(q-.17*vec2(sin(an),-cos(an)))));}
  else if(m<3.5){c=vec3(.012,.011,.014);gl=1.;sss=0.;}
  else if(m<4.5){c=vec3(.97,.56,.58);sss=.8;}
  else if(m<5.5){c=vec3(.93,.78,.55);}
  else if(m<6.5){c=vec3(.68,.022,.035);gl=.1;sc=vec3(1.,.15,.1);sss=.55;}
  else if(m<7.5){c=vec3(.97,.96,.95);gl=.0;sss=.7;sc=vec3(.9,.92,1.);}
  else if(m<8.5){float a=atan(p.x,p.z);c=mix(vec3(.02,.2,.13),vec3(.04,.31,.2),.5+.5*sin(a*34.+p.y*18.));gl=.03;sc=vec3(.2,.7,.4);sss=.3;}
  else {c=vec3(.16,.115,.105);}
  vec3 L=normalize(vec3(-.5,.75,.72)),F=normalize(vec3(.85,.15,.55)),B=normalize(vec3(.35,.5,-.8));
  float sh=shadow(p+n*.012,L),A=ao(p,n),dl=dot(n,L);
  float dif=mix(max(dl,0.),max((dl+.45)/1.45,0.),.55); 
  vec3 li=vec3(1.34,1.28,1.2)*dif*mix(.32,1.,sh)+vec3(.36,.43,.56)*(.55+.45*n.y)*A+vec3(.36,.33,.36)*max(dot(n,F),0.)*A+vec3(.34,.27,.26)*max(-n.y,0.)*A;
  li+=sc*sss*.2*(1.-sh*.6)*smoothstep(-.4,.5,dl)*A;
  vec3 col=c*li;
  float fr=pow(1.-max(dot(n,v),0.),3.5);col+=vec3(.72,.82,1.)*fr*(.32+.5*max(dot(n,B)+.4,0.))*A*(m>2.5&&m<3.5?.35:1.);
  vec3 H=normalize(L+v);float sp=pow(max(dot(n,H),0.),mix(28.,150.,gl));col+=gl*sp*sh*vec3(1.)*.55;
  vec3 rf=reflect(-v,n);col+=gl*.16*smoothstep(.35,.8,rf.y)*(m>2.5&&m<3.5?1.6:.6)*A;
  if(m>2.5&&m<3.5){vec3 e=vec3(abs(hp.x),hp.yz)-vec3(.42,.1,.795);float sx=hp.x>0.?1.:-1.;vec2 g=vec2(e.x*sx,e.y);float k=(1.-lid)*(1.-smoothstep(.6,.9,BLINK));
    col=mix(col,vec3(1.),k*(1.-smoothstep(.034,.042,length((g-vec2(-.035+LOOK.x*.025,.075+LOOK.y*.02))*vec2(1.,.9)))));col=mix(col,vec3(1.),.75*k*(1.-smoothstep(.014,.022,length(g-vec2(.025+LOOK.x*.025,-.075)))));}
  col=col*(1.+col*.12)/(1.+col*.42);col=pow(clamp(col,0.,1.),vec3(1./2.2));col=mix(col,col*col*(3.-2.*col),.28);
  O=vec4(col,1.);}
