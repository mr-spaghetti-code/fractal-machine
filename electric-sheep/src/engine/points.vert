#version 300 es
precision highp float;
precision highp int;

// Each lane describes one independent IFS. During a morph both lanes
// consume the same random address, including the Julia root decisions.
uniform vec4 motion[2]; // phase, swirl, magnification, angle
uniform vec4 space[2];  // lift, yaw, pitch, Gaussian diameter
uniform vec4 view[2];   // pan.xy, seed, lineage
uniform ivec2 model[2]; // transform family, order
uniform vec4 opA[2], opB[2], opC[2], graph[2];
uniform vec2 resolution;
uniform vec4 lens;      // live field center, strength, twist
uniform float morph;
uniform int route;
uniform uint tick;
out float tint;
out float energy;
flat out float diameter;
flat out vec2 axis;

// Independent deterministic chaos-game trajectories. The low bits of a
// sequential vertex ID would otherwise show up as long bright bands.
uint state;
float rand() {
  state = state * 747796405u + 2891336453u;
  uint w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return float((w >> 22u) ^ w) / 4294967296.;
}
mat2 rot(float a) {
  float c=cos(a), s=sin(a);
  return mat2(c,s,-s,c);
}
vec2 polar(float a) {return vec2(cos(a),sin(a));}
vec2 cmul(vec2 a,vec2 b){return mat2(a,vec2(-a.y,a.x))*b;}
vec2 inv(vec2 p) { return p*vec2(1,-1)/max(.001,dot(p,p)); }
vec2 julia(vec2 p,float r) {
  return sqrt(length(p))*polar(0.5*atan(p.y,p.x)+step(0.5,r)*3.14159);
}
// The fiber of a complex number under the Hopf map on S³. Rotating
// both complex components by a common phase leaves their ratio fixed.
vec3 fiber(vec2 p, float phase, float angle) {
  vec2 v=polar(phase);
  vec4 h=vec4(cmul(p,v),v)*inversesqrt(1.+dot(p,p));
  h.xw=rot(angle)*h.xw;
  h.yz=rot(.47*angle)*h.yz;
  return h.xyz/(1.34-h.w);
}
// Keep a packet on a single transverse strip. The odd multipliers
// permute the power-of-two grids without losing any addresses.
uint stripOf(uint address){return ((address>>5u)*37u)&63u;}
float departure(uint address){
  return (float((stripOf(address)*23u)&63u)+.5)/64.;
}
// Each gene defines a map in a moving local chart. In order: operation,
// axis angle, strength, eccentricity. There are no discontinuous angle cuts.
vec2 variation(vec2 p,vec4 gene,float clockPhase){
  float e=gene.w;
  float wave=sin(clockPhase+gene.y);
  float angle=gene.y+.18*wave;
  mat2 basis=rot(angle);
  vec2 q=basis*p;
  float x=q.x,y=q.y,r=dot(q,q);
  int op=int(gene.x);
  if(op==1){
    // A symplectic kick. Alternating shears preserve local area.
    q.x+=.55*sin((2.4+e)*y+.55*wave);
    q.y+=.52*sin(3.1*q.x+e-.43*wave);
  }else if(op==2){
    // A softened pole with a moving center.
    vec2 o=vec2(.48*e,.27*wave);
    vec2 d=q-o;
    q=o+d*(1.26+.19*wave)/(.18+dot(d,d));
  }else if(op==3){
    // A displaced fractional linear transformation.
    vec2 d=vec2(.41+.16*e,.24*wave);
    q=cmul(q+d,inv(vec2(1.,0.)+cmul(q,d*vec2(1.,-1.))))-d;
  }else if(op==4){
    // Wrap a strip onto a funnel without a seam.
    q=(.94+.52*y/(1.+.23*y*y))*polar(x*(1.93+.56*e)+.28*wave);
  }else if(op==5){
    // A quadratic complex map with a bounded outer lobe.
    q=cmul(q,q)*(1.7/(.95+r))+vec2(.31*e,.29*wave);
  }else if(op==6){
    // A localized vortex leaves the outskirts almost untouched.
    vec2 o=vec2(.51*e,.29*wave);
    vec2 d=q-o;
    q=o+rot((1.94+1.11*e)/(.34+dot(d,d)))*d;
  }else if(op==7){
    // Fold along a bent crease.
    float bend=.3*sin(2.8*x+wave)+.23*e;
    q.y=sqrt((y-bend)*(y-bend)+.002)+bend-.47;
    q.x+=.38*sin(2.7*q.y+e);
  }else if(op==8){
    // A regularized Joukowski map forms two distinct cusps.
    q=.82*q+(.37+.16*e)*vec2(x,-y)/(.084+r)+vec2(0.,.16*wave);
  }else if(op==9){
    // An elliptic cross-section twisted out of plane.
    float s=2.8*x+.55*wave;
    q=vec2(x+.35*sin(2.7*y+e),y*cos(s)+.37*sin(s));
  }else if(op==10){
    // Spin a succession of annuli in opposite directions.
    q=rot((1.03+.48*e)*sin(3.6*sqrt(r)+wave))*q;
  }else if(op==11){
    // Bilinear shear followed by a parabolic return.
    q=vec2(.92*x+.57*x*y/(.63+r),y+.88*x*x/(.57+x*x)-.39);
    q.x+=.38*sin((2.8+e)*q.y+wave);
  }else{
    // Complex sine, with rational approximants for the hyperbolic factors.
    float v=y*inversesqrt(1.+.64*y*y);
    q=vec2(sin(x*(1.66+.35*e)+.33*wave)*(.94+.48*v*v),
           cos(1.45*x+.22*wave)*v*1.27);
  }
  // Only compress the tail near a singularity. Keep the inner drawing open.
  q*=inversesqrt(1.+.036*dot(q,q));
  return mix(p,rot(-angle)*q,gene.z);
}

// A continuous coordinate runs along each fiber. A separate, discrete
// address picks the ribbon and its pigment. Only the transverse coordinate
// has a little scatter, so the line survives magnification.
vec4 filament(int family, float u, float v, float noise, float phase, float t, float seed, float w, float gene, vec4 splice, float strength){
  float h=fract(gene*17.37), j=fract(gene*39.13), k=fract(gene*7.23);
  float a=sin(.235*t+seed), b=sin(.176*t+.81*seed), c=cos(.29*t-.52*seed);
  float turn=6.2831853;
  float ang=turn*u;
  // Let some addresses follow a return map. Rare returns form loose
  // outriders and tiny nested copies rather than a uniform background.
  float ticket=min(.999999,phase/turn);
  float returns=family==24?.17:(family==28?.14:.32+.12*k);
  float branch=ticket<1.-returns?0.:4.+floor(2.999*(1.-ticket)/returns);
  if(branch>4.5 && family!=27 && family!=29){
    // Smaller address alphabets concentrate the subsidiary light on
    // occasional brilliant hairs instead of uniformly filling the gaps.
    v=.055+.89*floor(v*5.)*.25;
  }
  float number=13.+floor(25.*h);
  float id=floor(v*number);
  float spacing=fract(37.131*id+.317);
  float line=(id+.2+.6*spacing)/number;
  float side=2.*line-1.;
  float soft=noise*noise*noise*(.32+1.25*spacing*spacing);
  float satellite=step(4.,branch);
  if(satellite>0.) soft*=.23;
  float strand=side+soft*(.72+2.7*j)/number;
  float color=fract(id*.618034+gene);
  float z=.23*strand;
  vec2 p=vec2(0.,0.);
  if(family==22){
    // Sweep an open bundle through alternating transverse shears. Folds
    // focus adjacent fibers into bright caustics without closing their ends.
    float x=(u-.5)*5.8;
    float m=1.25+1.4*h;
    float s=strand*(.33+.22*j);
    p=vec2(x,s+.34*sin(m*x+b+s*2.)+.25*sin(1.63*x-.47*t));
    p.x+=.63*sin(p.y*3.1+.65*a+.23*w);
    p.y+=.49*sin(p.x*(1.45+k)+.48*t+s)+.26*a;
    p.x+=.46*sin(p.y*2.25+p.x*1.24+c);
    p.y+=.16*sin(4.5*p.x-1.5*p.y+.31*t);
    p.y+=.16*side*cos(.74*x+1.2*s);
    p.x+=.21*side*sin(1.9*x+1.1*s+.19*t);
    p.y+=.14*sin(.33*t+2.8*strand+1.3*x);
    z+=.24*cos(x*2.+s);
    color=fract(floor(id/4.)*.298+.122*id+gene);
  }else if(family==23){
    // Iterate a family of nested ellipses through an off-axis vortex.
    float r=.93+.79*strand+.084*soft;
    if(branch<.5 && v>.54)r=.94+.115*strand+.22*soft;
    if(branch>3.5)r=1.35+.98*strand+.035*soft;
    float f=2.+floor(h*4.);
    float ripple=sin(f*ang+4.1*strand+.33*t);
    p=polar(ang)*r*vec2(1.1,.73)+vec2(.33+.2*a,-.17);
    p+=polar(ang*(f+1.)-strand*3.+.46*t)*(.052+.13*j);
    vec2 d=p-vec2(.12*b+.17,-.24*c);
    p=rot((3.8+1.65*w)/(dot(d,d)+.62))*d+vec2(.22*b,.18*c);
    p.y+=.21*sin(p.x*3.2+strand+.41*t);
    p+=.071*polar(f*ang+strand*5.+a)*sin(3.*ang+strand*11.+.3*t);
    z=.25*ripple+.21*side;
    color=.19+.81*fract(.53+id*.191+gene);

    if(v>.54 && branch<.5)color=.71+.21*sin(ang*2.+strand*4.+b);
  }else if(family==24){
    // Conjugate a contracting spiral by a fractional linear map. The
    // omitted inside of the generating annulus becomes a moving aperture.
    float group=floor(v*3.);
    float q=fract(v*3.);
    float width=.81*soft+.15*(q-.5);
    float s=ang*2.47;
    float r=(1.55+width)*exp(-(.177+.012*b)*s);
    vec2 center=polar(1.12*group+.43*a)*(.83+.2*cos(2.*group+b));
    p=polar(s+.91*group+.25*t)*r+center;
    vec2 pole=vec2(.37+.16*h+.085*a,.16*c);
    p=cmul(p+pole,inv(vec2(1.,0.)+cmul(p,pole*vec2(1.,-1.))));
    p-=vec2(.38,.06);
    p.x*=1.48;
    color=.19+.16*fract(group*.39)+.08*sin(s)+.31*abs(soft)+.62*step(.93,q);
    z=.2*sin(s);
  }else if(family==25){
    // A kicked rotor. The same initial sheet can be a few clean folds
    // or a turbulent skein, depending on its conserved kick coefficients.
    p=vec2((u-.5)*5.6,.52*strand+.17*sin(ang*2.+b));
    for(int i=0;i<4;i++){
      if(i==3 && gene<.48)break;
      float stepTime=.17*t+float(i)*1.73;
      p.y+=(.44+.29*h+.095*w)*sin((2.7+1.4*j)*p.x+stepTime+.3*a);
      p.x+=.53*sin(2.9*p.y-.38*stepTime)+.1*p.y;
    }
    p*=vec2(.87,.8);
    p.y+=.19*sin(3.1*p.x+2.4*strand+.21*t);
    z=.24*sin(3.*p.y+a);
    color=fract(.22*floor(line*7.)+.174*id+gene);
  }else if(family==26){
    // Logarithmic fans with self-similar satellite centers.
    float arm=floor(v*4.);
    float spread=fract(v*4.)-.5;
    spread=mix(spread,(floor(spread*19.)+.5+soft*.33)/19.,.95);
    float l=ang*(1.22+.67*h);
    float r=1.93*exp(-l*(.20+.042*b));
    float offset=arm*1.57+.19*sin(arm*3.+a);
    vec2 center=polar(offset+.27*t)*(.53+.21*b);
    p=center+r*polar(offset+l+.32*t+spread*(.91+.32*c));
    p.y+=.18*sin(2.5*p.x+.45*t);
    p.x+=.22*sin(2.9*p.y+b);
    p.x*=1.36;
    color=fract(arm*.28+.18*spread+.21*sin(9.*spread)+.27);
    z=.32*cos(l+offset);
  }else if(family==27){
    // Inversions of a family of circles in three disjoint mirrors. Every
    // address names a chain of reflections, not an ornament on the image.
    float code=floor(125.*v*v*v);
    float band=fract(125.*v*v*v)-.5;
    float i0=floor(fract(code*.618034)*3.);
    p=polar(i0*2.094+.17*t)*.79+polar(ang)*(.59+.16*band+.024*soft);
    float last=i0;
    for(int i=0;i<5;i++){
      if(code<1.)break;
      float bit=code-2.*floor(code*.5);
      last=fract((last+1.+bit)/3.+.00001)*3.;
      vec2 center=polar(2.094395*last+.17*t)*.79;
      vec2 d=p-center;
      p=center+d*(.48+.15*a+.06*w)/max(.036,dot(d,d));
      code=floor(code*.39);
    }
    p=cmul(p+vec2(.29*c,.22*b),inv(vec2(1.,0.)+cmul(p,vec2(.29*c,-.22*b))));
    p*=1.68;
    color=fract(.32*last+band*.16+.32*i0+.23);
  }else if(family==28){
    // Parallel fibers of a warped torus projected obliquely.
    float f=2.+floor(2.*j), g=f+1.+floor(1.99*h);
    if(g==4.||g==6.)g+=1.;
    float l=f*ang+.42*strand+.21*t;
    float v0=g*ang+strand*(1.38+.54*c)+.34*t;
    float r=.91+(.43+.1*a)*cos(v0);
    p=polar(l)*r;
    z=.56*sin(v0);
    p.y=.64*p.y+.64*z;
    p.x+=.36*sin(v0+l+.31*b)+.21*sin(3.*l+strand+.23*t);
    p.y+=.19*sin(3.2*p.x+b);
    p.x*=1.12;
    color=fract(id*.073+.47*floor(id/5.)+gene);
  }else{
    // A thin seed curve is copied down a random affine tree. Siblings
    // inherit position and color, but turn through different angles.
    float path=floor(v*v*64.);
    float local=fract(v*v*64.)-.5;
    p=vec2(1.42*cos(ang),.43*sin(ang+.26*t)+.12*local+.018*soft);
    color=.18+.18*line;
    for(int i=0;i<6;i++){
      if(path<1.)break;
      float branch=path-2.*floor(path*.5);
      float signSide=2.*branch-1.;
      p=rot(.34*a+signSide*(.59+.23*j+.1*w))*(p*vec2(.82,.63));
      p+=vec2(signSide*(.48+.11*c),.16*b);
      color=color*.61+branch*.39;
      path=floor(path*.43);
    }
    p.y+=.36*sin(2.9*p.x+b);
    p.x+=.29*sin(2.4*p.y+.4*t);
  }
  // In a splice, alter the generating sheet itself. Every daughter
  // curve then inherits the changed geometry through its own return map.
  if(strength>0.) p=mix(p,variation(p,splice,.18*t),strength);
  if(satellite>0.){
    // Branches share a parent curve but have different magnifications,
    // orientations and pigment histories. The weights are independent of time.
    if(branch<5.){
      p=rot(-.78+.44*b)*(p*vec2(.95,1.21))+vec2(.26*a,.17);
      p.x+=.42*sin(2.1*p.y+1.7*c);
      color=.45*color+.48;
    }else if(branch<6.){
      vec2 origin=vec2(.44+.27*c,-.12+.27*a);
      vec2 q=p-origin;
      p=origin+rot(.74+.31*a)*q*(.9+.17*h)/(.105+dot(q,q));
      p.y+=.23*cos(p.x*3.+.2*t);
      color=1.-.79*color;
    }else{
      p=rot(.82+.54*a)*(p*vec2(1.38,.81))-vec2(.27,.36*b);
      p+=.21*sin(3.4*p.yx+seed+.28*t);
      color=fract(color+.37);
    }
    z-=.29;
  }
  // Give a handful of thin return paths the opposite end of the
  // gradient. These glints travel with the curve even under a lens.
  if(family==23 && branch>4.5 && v>.72)color=.003;
  if(family==25 && branch==4. && v>.48)color=.248;
  if(family==24 && branch>4.5)color=.976;
  // An inherited optical transform deforms the whole family. Its discrete
  // topology is fixed for the lifetime of a flame. The pole moves smoothly.
  if(gene>.68){
    vec2 d=vec2(.21*a+.19,.17*b);
    p=cmul(p+d,inv(vec2(1.,0.)+cmul(p,d*vec2(1.,-1.))))-d;
  }else if(gene>.37){
    vec2 d=p-vec2(.44*b,.28*a);
    p+=rot((.89+1.14*k)/(dot(d,d)+.53))*d-d;
  }
  p=rot((.095+.26*w)*dot(p,p)/(1.+.21*dot(p,p)))*p;
  if(family==24){
    float aperture=.014+.019*j;
    p*=.84+aperture/max(1e-9,dot(p,p));
    p+=vec2(-.63+.22*b,-.36+.16*a);
  }
  return vec4(p,z,clamp(color,.002,.998));
}
// A small iterated function system over an incoming orbit or ribbon.
// The address chooses a path once. Only continuous coefficients move.
vec4 compose(vec3 pos,float value,vec4 A,vec4 B,vec4 C,vec4 graph,float draw,float t){
  float clockPhase=.21*t+graph.w;
  vec2 inputXY=pos.xy;
  int routeId=int(graph.y);
  vec2 p=routeId==5 ? inputXY : variation(inputXY,A,clockPhase);
  float pigment=value;
  float skew=graph.z, drift=sin(.77*clockPhase);
  if(routeId==0){
    p=variation(p,B,-.81*clockPhase);
    p=variation(p,C,clockPhase+.75);
  }else if(routeId==1){
    // Two children of a common ancestor. Each gets its own axis and tint.
    float branch=step(.5+.18*skew,draw);
    float signX=branch*2.-1.;
    p=variation(p,mix(B,C,branch),clockPhase+signX);
    p=rot(.45*signX*skew)*p*.87+signX*vec2(.53,.18*drift);
    pigment=mix(value,branch,.33);
  }else if(routeId==2){
    // Feed the result back through either of two contractions. Repeated
    // addresses draw miniatures at three scales inside the larger form.
    float code=floor(draw*draw*8.);
    for(int i=0;i<3;i++){
      if(code<1.)break;
      float bit=code-2.*floor(.5*code);
      float side=bit*2.-1.;
      p=variation(p,mix(B,C,bit),.68*clockPhase+side);
      p=rot(side*(.7+.52*skew))*p*.64+vec2(.62*side,.28*drift);
      pigment=mix(pigment,bit,.22);
      code=floor(.5*code);
    }
  }else if(routeId==3){
    // Compile an alternating return word, then focus the result through C.
    vec2 base=p;
    for(int i=0;i<3;i++){
      p=variation(p,i==1?A:B,clockPhase+float(i)*.83);
      p=mix(p,base,.19+.09*skew);
    }
    p=variation(p,C,-.53*clockPhase);
  }else if(routeId==4){
    // Reflect one branch between two maps.
    float branch=step(.5,draw);
    p=variation(p,B,clockPhase*.71);
    p.y=mix(p.y,-p.y,branch)+.26*skew;
    p=variation(p,C,clockPhase+.6);
    pigment=mix(value,1.-value,.68*branch);
  }else{
    // A has already entered the recurrence. Project the result of B
    // through C, retaining a portion of its original depth.
    p=variation(p,B,-clockPhase);
    p.y+=.22*pos.z;
    p=variation(p,C,clockPhase*.75);
  }
  float amount=graph.x;
  float lift=.24*sin(1.89*p.x-.75*p.y+clockPhase)+.14*skew;
  return vec4(mix(inputXY,p,amount),pos.z+lift*amount,mix(value,pigment,amount));
}
vec4 orbit(int lane,out vec2 tangent){
  int family=model[lane].x, symmetry=model[lane].y;
  float seed=view[lane].z;
  float t=motion[lane].x;
  float rotation=motion[lane].w;
  float w=motion[lane].y;
  float a=sin(.42*t+seed), b=sin(.31*t+seed*1.7), c=cos(.253*t+seed*.3);
  // Reset for each orbit. No conditional branch may advance the RNG.
  state=uint(gl_VertexID)+tick*19785664u;
  float first=rand()-.5;
  float second=rand()-.5;
  vec2 p=vec2(first,second);
  float col=rand(), z=p.x;
  float phase=rand()*6.283185;
  mat2 r1=rot(.59+.12*a+.21*w), r2=rot(-1.12+.21*b);
  vec3 segment=vec3(0);
  float strength=graph[lane].y==5.?graph[lane].x:0.;
  if(family>=22){
    // A jittered 1024 x 64 net spreads each page of 65536 samples
    // across arc position and ribbon ID. Stratify the return selection
    // across pages as well, with a different phase in each cell.
    uint n=uint(gl_VertexID)+tick*19785664u;
    uint column=((n&31u)<<5u)|((n>>11u)&31u);
    uint cell=(stripOf(n)<<10u)|((column*633u)&1023u);
    float u=(float(cell&1023u)+p.x+.5)/1024.;
    float v=(float(cell>>10u)+p.y+.5)/64.;
    uint band=((n>>16u)*5u+((cell*747796405u)>>27u))&7u;
    phase=(float(band)*6.283185+phase)*.125;
    vec4 curve=filament(family,u,v,2.*col-1.,phase,t,seed,w,view[lane].w,opA[lane],strength);
    p=curve.xy;z=curve.z;col=curve.w;
    segment=vec3(-p.y,p.x,.01);
  }else{
    for(int i=0;i<16;i++){
      float q=rand();
      float branch=fract(q*283.353);
      vec2 old=p;
      float oldZ=z;
      if (family==0){
        if(q<.57){
          p=r1*p*.795+vec2(.406+.059*c,.015*b);
          col=col*.86+.021;
        }else if(q<.90){
          p=r2*vec2(-p.x,p.y)*.594-vec2(.41,.13+.12*a);
          p=rot(dot(p,p)*(.62+.16*b))*p;
          col=col*.62+.35;
        }else{
          p=inv(p-vec2(1.31,-.3))*.59+vec2(.81,-.22);
          col=col*.35+.27;
        }
      }else if(family==1){
        if(q<.45){
          p=inv(p+vec2(1.27+.14*a,.13*b))*.96-vec2(.6,.04);
          col=col*.81+.13;
        }else if(q<.91){
          p=rot(2.401+.07*b)*p*.955+vec2(.21,.06);
          col=col*.91+.015;
        }else{
          p=julia(p-vec2(.46,.15),branch)*.86;
          col=.25+.71*col;
        }
      }else if(family==2){
        if(q<.54){
          p=julia(p+vec2(.62+.13*b,.04*a),branch)*.738;
          col=col*.52+.04;
        }else if(q<.93){
          p=rot(1.1+.14*c+dot(p,p)*1.6)*p*.88+vec2(.35,.15*a);
          col=col*.72+.278;
        }else{
          p=sin(p.yx*2.6+.5)*.86;
          col=col*.72+.14;
        }
      }else if(family==3){
        if(q<.56){
          p=rot(.378+.046*c)*p*.932+vec2(.23,.07*b);
          col=col*.88+.1;
        }else if(q<.9){
          p=rot(.24*a)*sin(p.yx*1.71)*vec2(.81,.32)+vec2(.07,.05);
          col=col*.63+.012;
        }else{
          p=inv(p+vec2(.85,.2))*1.13;
          col=.13+.72*col;
        }
      }else if(family==4){
        if(q<.55){
          p=rot(.62+.067*a)*p*.792+vec2(.382,.02*b);
          col=col*.8+.014;
        }else if(q<.91){
          p=inv(p+vec2(.85+.12*b,.42))*vec2(.62,-.57)-vec2(.94,.2+.09*c);
          col=col*.53+.458;
        }else{
          p=rot(-1.52)*p.yx*.732+vec2(-.61,.28);
          col=col*.66+.17;
        }
      }else if(family==5){
        if(q<.55){
          p=rot(.43+.06*c)*p*.868-vec2(.16,.19+.05*a);
          col=col*.79+.183;
        }else if(q<.89){
          p=vec2(.89*sin(1.9*p.y+.6*a),.52*cos(p.x*2.+.31*b))+.08*p;
          col=col*.51+.024;
        }else{
          p=inv(p+vec2(1.15,.3))*.78+vec2(-.35,.17);
          col=col*.54+.24;
        }
      }else if(family==6){
        if(q<.36){
          p=rot(.61+.05*a)*p*.842+vec2(.36,.04*b);
          col=col*.68+.294;
        }else if(q<.79){
          p=rot(-1.62+.22*c)*p*.79-vec2(.63,.11*b);
          col=col*.75+.021;
        }else{
          p=vec2(sin(1.8*p.y+.38*b),cos(p.x*.76+.18*a))*.83;
          col=col*.58+.146;
        }
      }else if(family==7){
        if(q<.666){
          p=cmul(p,p)*(.96/(.74+dot(p,p)))+vec2(-.7,.15+.12*a);
          col=col*.77+.214;
        }else if(q<.962){
          p=rot(.6+.18*c)*p.yx+vec2(.035,.32);
          col=col*.51+.012;
        }else{
          p=julia(p+.16,branch);
          col=col*.79+.11;
        }
      }else if(family==8){
        if(q<.68){
          p=rot(-.372+.043*b)*p*.898+vec2(.29,.032*a);
          col=col*.84+.014;
        }else if(q<.958){
          p=(p.yx+vec2(.3,.2))*vec2(.46,.64);
          p=rot(1.84*dot(p,p)+.4*a)*p;
          col=col*.44+.53;
        }else{
          p=inv(p-vec2(.28,.64))*.86;
          col=col*.65+.14;
        }
      }else if(family==9){
        if(q<.59){
          p=rot(.42+.035*a)*p*.872+vec2(.31,.034*b);
          col=col*.86+.131;
        }else if(q<.957){
          p=rot(-.88+.16*b)*p*vec2(.58,.33)-vec2(.64,.025*a);
          p+=vec2(.126*c,.39)*sin(3.1*p.x+1.25+.33*b);
          col=col*.51+.02;
        }else{
          p=inv(p+vec2(1.3,.32))*.89;
          col=col*.47+.22;
        }
      }else if(family==10){
        if(q<.64){
          p=rot(.498+.025*a)*p*.873+vec2(.32,.062*b);
          col=col*.84+.016;
        }else if(q<.945){
          p=rot(-.78+.2*c)*p*vec2(.818,.19)-vec2(.38,.025*a);
          p=cmul(p,p)*.69+vec2(-.64,.038*b);
          col=col*.34+.637;
        }else{
          p=p.yx*vec2(.66,.69)-vec2(.74,.04);
          col=col*.7+.13;
        }
      }else if(family==11){
        if(q<.5){
          p=rot(.71+.06*a)*p*.83+vec2(.36,.025*b);
          col=col*.85+.139;
        }else if(q<.933){
          p=rot(-.55+.035*c)*p*.88-vec2(.27,.03*a);
          col=col*.7+.018;
        }else{
          p=vec2(cos(p.y*2.+a),sin(p.x*1.6))*1.13;
          col=col*.4+.27;
        }
      }else if(family==12){
        if(q<.635){
          p=julia(p+vec2(-.2+.092*b,.52+.05*a),branch)*.876;
          col=col*.77+.213;
        }else if(q<.93){
          p=inv(p+vec2(1.16,.05))*vec2(.46,-.38)-vec2(.35,.69);
          col=col*.38+.021;
        }else{
          p=rot(-1.6)*p*.81+vec2(.23,.14);
          col=col*.62+.21;
        }
      }else if(family==13){
        // A three-branch gasket on the base of the Hopf fibration.
        float k=floor(q*3.);
        p=rot(.27+.18*a)*p*.308+.76*polar(2.094395*k+.24*b);
        col=col*.48+.26*k;
      }else if(family==14){
        // Linked vortices. z is fed back into the next planar branch.
        float k=floor(q*3.);
        p=rot(2.094395*k+.56+.2*a)*p;
        vec2 u=rot(1.24+.36*b+.28*p.y)*vec2(p.x,z);
        p.x=u.x;
        z=u.y;
        p=.657*p+vec2(.47,.105*c);
        z=z*.52+.205*(k-1.);
        col=col*.76+.12*k;
      }else if(family==15){
        // A twisted pair of helical contractions around a moving axis.
        float s=q<.5?-1.:1.;
        p=rot(s*.67+.41*a)*p;
        vec2 u=rot(1.25+.23*b)*vec2(p.y,z);
        z=u.y*.685+.43*s;
        p=.693*vec2(p.x,u.x)+vec2(.29,-.12*s);
        col=col*.68+max(0.,s)*.32;
      }else if(family==16){
        // Three conformal maps of the disk form a circle packing.
        float k=floor(3.*q);
        const vec2 edge=vec2(2.7320508,0.);
        p=rot(2.094395*k)*cmul(vec2(1,0)+.7320508*p,inv(edge-p));
        col=mix(col,.5*k,.34);
      }else if(family==17){
        // Each address follows the torus knot, but the cross-section is
        // itself an iterated triangular braid.
        float k=floor(q*3.);
        p=.46*(rot(.84+.17*b)*p)+.54*polar(2.094395*k);
        col=.3*col+.35*k;
      }else if(family==18){
        // An oscillating strip of caustics, with a contracted sine feedback.
        float s=q<.5?-1.:1.;
        p.x=.5*(p.x+s);
        p.y=.43*p.y+.43*sin(4.*p.x+a+1.25*s)+.22*sin(8.*p.x+.6*b);
        z=.58*z+.42*col;
        col=.62*col+.19*(s+1.);
      }else if(family==19){
        // Cube sponge. Twenty addresses select 8 corners or 12 edge centers.
        float k=floor(q*20.);
        vec3 base=2.*vec3(mod(k,2.),mod(floor(k*.5),2.),mod(floor(k*.25),2.))-1.;
        if(k>=8.){
          base.z=0.;
          if(k>=16.)base=base.zxy;
          else if(k>=12.)base=base.xzy;
        }
        p=p*.235+base.xy*.58;
        z=z*.235+base.z*.42;
        col=col*.54+k*.024;
      }else if(family==20){
        // A stem and two bending side shoots.
        if(q<.728){
          p=rot(.08*a+.048)*p*vec2(.713,.855)+vec2(0.,.158);
          col=col*.9+.084;
        }else{
          float signSide=q<.864?-1.:1.;
          p=rot(signSide*(.79+.14*b))*(p*vec2(.397,.47)+vec2(0.,.486));
          p.y-=.81;
          col=.49*col+.14*step(0.,signSide)+.024;
        }
      }else{
        // Recursive elliptic orbits, bracketed by two spherical inversions.
        if(q<.67){
          p=rot(.62+.058*a)*p*.904+vec2(.19,.032*b);
          col=col*.862+.114;
        }else if(q<.947){
          p=cmul(vec2(.62,.13),inv(p+vec2(1.15,.11*b)))-vec2(1.02,.055);
          col=col*.58+.033;
        }else{
          p=inv(p-vec2(.43,.26))*.81;
          col=col*.51+.16;
        }
      }
      // Replace two internal iterates. Subsequent contractions and
      // branch choices propagate this change down the attractor.
      if(strength>0. && (i==10 || i==13)){
        p=mix(p,variation(p,opA[lane],.18*t+float(i)),strength);
      }
      // A stable, signed area history. Two paths can cross in x/y and
      // still be separated by the direction of their last few turns.
      if(family<14) z=.7*z+.30*clamp(old.x*p.y-old.y*p.x,-1.,1.);
      segment=vec3(p-old,1.32*(z-oldZ));
    }
    if (family==11) p=inv(p+vec2(.05,.04))*.66;
    if (family==12) p=rot(2.5*length(p)+.2*a)*p;
    if(family==16){
      vec2 d=vec2(.32*b,.35*a);
      p=cmul(p+d,inv(vec2(1.,0.)+cmul(p,d*vec2(1,-1))));
      z=sin(length(p)*3.141593)*.52;
      col=.5+.42*sin(col*7.+atan(p.y,p.x)+c);
    }else if(family==17){
      float u=3.*phase+.65*a, v=2.*phase+.3*b;
      vec2 section=rot(7.*phase+.46*t)*p*.16+polar(u)*(.34+.08*c);
      p=polar(v)*(.89+section.x);
      z=section.y;
      col=.58*col+.21+.20*cos(phase+.31*t);
    }else if(family==18){
      float k=phase*1.5;
      vec2 root=p;
      p.x=root.x*1.56+.28*sin(k+root.y*2.4);
      p.y=root.y*.49+.19*sin(k*(1.33+.06*b)+6.*root.x+a)+.28*cos(3.8*root.x-.56*t);
      z=.38*sin(phase+root.y*2.)+.09*b;
      col=.48+.46*sin(k+root.y+2.8*root.x);
    }else if(family==19){
      p=rot(.18*b*z)*p;
    }else if(family==20){
      p*=vec2(1.1,1.2);
      z=.38*sin(3.2*p.y+.52*t)*p.x;
      col+=.15*sin(p.x*5.+p.y*2.);
    }else if(family==21){
      vec2 pole=vec2(.52+.15*c,.25*b);
      p=cmul(p+pole,inv(vec2(1.,0.)+cmul(p,pole*vec2(1,-1))));
      z=.3*col;
    }
  }
  float curl=family>=22?0.:.42+.18*a+.8*w;
  mat2 rotationMatrix=rot(dot(p,p)*curl+rotation);
  // Transport the orbit's last secant with the Jacobian of the swirl.
  segment.xy=rotationMatrix*(segment.xy+2.*curl*dot(p,segment.xy)*vec2(-p.y,p.x));
  p=rotationMatrix*p;
  if(family==3) {p=rot(.98*sin(3.75*length(p)+.32*b))*p; p.x*=1.12;}
  if(family<22){p.y*=.83;segment.y*=.83;}
  if(family==3 && rand()<.5) {p=-p;col=.96-col;z=-z;}
  if(family<22)p*=1.13;
  if(family<22 && view[lane].w>0.){
    float g=view[lane].w;
    float power=smoothstep(.04,.33,g);
    vec2 pole=vec2(.28*sin(11.*g+.7*b),.31*cos(17.*g-.7*a));
    vec2 q=p-pole;
    if(g>.72){
      // Offset spherical inversion forms arcs and pockets of negative space.
      p=pole+q*(1.16+.27*c)/(.26+dot(q,q));
      p.x+=.21*sin(2.84*p.y+b);
    }else if(g>.43){
      p+=.28*sin(3.7*p.yx+7.*g+.6*a);
      p=rot(.43*sin(2.15*p.x+.54*b))*p;
    }else{
      p+=power*(rot((1.12+.57*c)/(.37+dot(q,q)))*q-q);
    }
    col=mix(col,.5+.48*sin(12.*col+4.6*g+.62*b),.37*power);
  }
  if(symmetry>1){
    if(rand()<.5){p.y=-p.y;segment.y=-segment.y;}
    mat2 radial=rot(6.283185*floor(rand()*float(symmetry))/float(symmetry));
    p=radial*p;
    segment.xy=radial*segment.xy;
  }
  float value=family>=22?col:clamp(.05+col*.92+.11*sin(5.*length(p)+b),0.,1.);
  vec3 pos=vec3(p,1.32*z);
  if(family==13) {
    pos=fiber(p,phase,t*.26+seed);
    // A fiber has a natural tangent independent of the address history.
    segment=fiber(p,phase+.005,t*.26+seed)-pos;
    value=.7*col+.3*abs(sin(phase+.3*t));
  }
  if(graph[lane].x>0.){
    vec4 grown=compose(pos,value,opA[lane],opB[lane],opC[lane],graph[lane],phase/6.283186,t);
    pos=grown.xyz;
    value=grown.w;
  }
  float depth=space[lane].x;
  if(depth>0.){
    mat2 yaw=rot(space[lane].y+.51*depth*a),pitch=rot(space[lane].z+.37*depth*b);
    pos.z*=depth;
    segment.z*=depth;
    pos.xz=yaw*pos.xz;
    segment.xz=yaw*segment.xz;
    pos.yz=pitch*pos.yz;
    segment.yz=pitch*segment.yz;
    float eye=1.-pos.z*.24;
    pos.xy/=max(.46,eye);
    if(eye>.46)segment.xy+=pos.xy*.24*segment.z;
  }else pos.z=0.;
  pos.xy=pos.xy*motion[lane].z+view[lane].xy;
  tangent=segment.xy/max(1e-6,length(segment.xy));
  return vec4(pos,value);
}
void main(){
  vec4 point;
  float radius;
  vec2 direction;
  // A shared start time per 32 addresses keeps work coherent on the GPU.
  // Evaluate the second trajectory only inside the moving part of the blend.
  float travel=float(route);
  if(route==2){
    state=(uint(gl_VertexID)>>5u)^0xa511e9b3u;
    float span=model[0].x==model[1].x?.46:.205;
    // A pair of sheets can move whole ribbons together, preserving
    // local order and pockets of black through the midpoint.
    bool ribbons=model[0].x>=22 && model[1].x>=22;
    float order=ribbons?departure(uint(gl_VertexID)+tick*19785664u):rand();
    float start=(1.-span)*order;
    travel=smoothstep(start,start+span,morph);
  }
  point=orbit(travel>=1.?1:0,direction);
  radius=mix(space[0].w,space[1].w,travel);
  if(travel>0. && travel<1.){
    vec2 rightAxis;
    vec4 right=orbit(1,rightAxis);
    vec2 delta=point.xy-right.xy;
    float split=dot(delta,delta);
    point=mix(point,right,travel);
    // Compensate for the variance lost when unrelated samples cross.
    point.xy*=1.+.64*travel*(1.-travel)*split/(split+.55);
    direction=mix(direction,rightAxis,travel);
  }
  if(lens.z>0.0001){
    vec2 d=point.xy-lens.xy;
    float force=lens.z*exp(-dot(d,d)*1.86);
    point.xy=lens.xy+rot(force*lens.w)*d*(1.-.48*force);
    direction=rot(force*lens.w)*direction;
    point.z+=.5*force;
  }
  tint=point.w;
  float depth=clamp(point.z,-1.6,1.6);
  diameter=radius>0.?clamp((radius+1.5)*resolution.y/720.*(1.+.25*depth),2.,17.):1.;
  // Point coordinates have their Y axis inverted.
  axis=length(direction)>.0001?normalize(direction)*vec2(1,-1):vec2(1,0);
  energy=exp(.56*depth);
  gl_Position=vec4(point.xy*vec2(resolution.y/resolution.x,1.),0.,1.);
  gl_PointSize=diameter;
}
