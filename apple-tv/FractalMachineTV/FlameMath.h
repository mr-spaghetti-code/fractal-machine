// Shared by the Metal vertex program and the scalar reference renderer.
// Keep the address stream identical on both sides of a morph.
#pragma once
#ifdef __METAL_VERSION__
#include <metal_stdlib>
using namespace metal;
using Rotation = float2x2;
#else
#include "ReferenceTypes.hpp"
#endif

struct Lane {
    float4 motion;  // phase, curl, scale, tilt
    float4 space;   // depth, yaw, pitch, splat width
    float4 view;    // offset, seed, lineage
    float4 model;   // family, symmetry, kaleidoscope count, reserved
    float4 opA, opB, opC, graph;
};

struct Frame {
    Lane a, b;
    float4 canvas;  // aspect, sample scale, tick, transition
    float4 film;    // exposure, bloom, hue, inverse density
    float4 light;   // history retention, density, dust time, brilliance
    float4 stops[5];
};

// From points.vert via electric-sheep/scripts/sync-apple-tv.mjs
inline float nextRandom(thread uint& state) {
  state = state * 747796405u + 2891336453u;
  uint w = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return float((w >> 22u) ^ w) / 4294967296.f;
}
inline Rotation rot(float a) {
  float c=cos(a), s=sin(a);
  return Rotation(float2(c,s),float2(-s,c));
}
inline float2 polar(float a) {return float2(cos(a),sin(a));}
inline float2 cmul(float2 a,float2 b){return Rotation(a,float2(-a.y,a.x))*b;}
inline float2 inv(float2 p) { return p*float2(1.f,-1.f)/max(.001f,dot(p,p)); }
inline float2 julia(float2 p,float r) {
  return sqrt(length(p))*polar(0.5f*atan2(p.y,p.x)+step(0.5f,r)*3.14159f);
}
// The fiber of a complex number under the Hopf map on S³. Rotating
// both complex components by a common phase leaves their ratio fixed.
inline float3 fiber(float2 p, float phase, float angle) {
  float2 v=polar(phase);
  float4 h=float4(cmul(p,v),v)*rsqrt(1.f+dot(p,p));
  h.xw=rot(angle)*h.xw;
  h.yz=rot(.47f*angle)*h.yz;
  return h.xyz/(1.34f-h.w);
}
// Keep a packet on a single transverse strip. The odd multipliers
// permute the power-of-two grids without losing any addresses.
inline uint stripOf(uint address){return ((address>>5u)*37u)&63u;}
inline float departure(uint address){
  return (float((stripOf(address)*23u)&63u)+.5f)/64.f;
}
// Each gene defines a map in a moving local chart. In order: operation,
// axis angle, strength, eccentricity. There are no discontinuous angle cuts.
inline float2 variation(float2 p,float4 gene,float clockPhase){
  float e=gene.w;
  float wave=sin(clockPhase+gene.y);
  float angle=gene.y+.18f*wave;
  Rotation basis=rot(angle);
  float2 q=basis*p;
  float x=q.x,y=q.y,r=dot(q,q);
  int op=int(gene.x);
  if(op==1){
    // A symplectic kick. Alternating shears preserve local area.
    q.x+=.55f*sin((2.4f+e)*y+.55f*wave);
    q.y+=.52f*sin(3.1f*q.x+e-.43f*wave);
  }else if(op==2){
    // A softened pole with a moving center.
    float2 o=float2(.48f*e,.27f*wave);
    float2 d=q-o;
    q=o+d*(1.26f+.19f*wave)/(.18f+dot(d,d));
  }else if(op==3){
    // A displaced fractional linear transformation.
    float2 d=float2(.41f+.16f*e,.24f*wave);
    q=cmul(q+d,inv(float2(1.f,0.f)+cmul(q,d*float2(1.f,-1.f))))-d;
  }else if(op==4){
    // Wrap a strip onto a funnel without a seam.
    q=(.94f+.52f*y/(1.f+.23f*y*y))*polar(x*(1.93f+.56f*e)+.28f*wave);
  }else if(op==5){
    // A quadratic complex map with a bounded outer lobe.
    q=cmul(q,q)*(1.7f/(.95f+r))+float2(.31f*e,.29f*wave);
  }else if(op==6){
    // A localized vortex leaves the outskirts almost untouched.
    float2 o=float2(.51f*e,.29f*wave);
    float2 d=q-o;
    q=o+rot((1.94f+1.11f*e)/(.34f+dot(d,d)))*d;
  }else if(op==7){
    // Fold along a bent crease.
    float bend=.3f*sin(2.8f*x+wave)+.23f*e;
    q.y=sqrt((y-bend)*(y-bend)+.002f)+bend-.47f;
    q.x+=.38f*sin(2.7f*q.y+e);
  }else if(op==8){
    // A regularized Joukowski map forms two distinct cusps.
    q=.82f*q+(.37f+.16f*e)*float2(x,-y)/(.084f+r)+float2(0.f,.16f*wave);
  }else if(op==9){
    // An elliptic cross-section twisted out of plane.
    float s=2.8f*x+.55f*wave;
    q=float2(x+.35f*sin(2.7f*y+e),y*cos(s)+.37f*sin(s));
  }else if(op==10){
    // Spin a succession of annuli in opposite directions.
    q=rot((1.03f+.48f*e)*sin(3.6f*sqrt(r)+wave))*q;
  }else if(op==11){
    // Bilinear shear followed by a parabolic return.
    q=float2(.92f*x+.57f*x*y/(.63f+r),y+.88f*x*x/(.57f+x*x)-.39f);
    q.x+=.38f*sin((2.8f+e)*q.y+wave);
  }else{
    // Complex sine, with rational approximants for the hyperbolic factors.
    float v=y*rsqrt(1.f+.64f*y*y);
    q=float2(sin(x*(1.66f+.35f*e)+.33f*wave)*(.94f+.48f*v*v),
           cos(1.45f*x+.22f*wave)*v*1.27f);
  }
  // Only compress the tail near a singularity. Keep the inner drawing open.
  q*=rsqrt(1.f+.036f*dot(q,q));
  return mix(p,rot(-angle)*q,gene.z);
}

// A continuous coordinate runs along each fiber. A separate, discrete
// address picks the ribbon and its pigment. Only the transverse coordinate
// has a little scatter, so the line survives magnification.
inline float4 filament(int family, float u, float v, float noise, float phase, float t, float seed, float w, float gene, float4 splice, float strength){
  float h=fract(gene*17.37f), j=fract(gene*39.13f), k=fract(gene*7.23f);
  float a=sin(.235f*t+seed), b=sin(.176f*t+.81f*seed), c=cos(.29f*t-.52f*seed);
  float turn=6.2831853f;
  float ang=turn*u;
  // Let some addresses follow a return map. Rare returns form loose
  // outriders and tiny nested copies rather than a uniform background.
  float ticket=min(.999999f,phase/turn);
  float returns=family==24?.17f:(family==28?.14f:.32f+.12f*k);
  float branch=ticket<1.f-returns?0.f:4.f+floor(2.999f*(1.f-ticket)/returns);
  if(branch>4.5f && family!=27 && family!=29){
    // Smaller address alphabets concentrate the subsidiary light on
    // occasional brilliant hairs instead of uniformly filling the gaps.
    v=.055f+.89f*floor(v*5.f)*.25f;
  }
  float number=13.f+floor(25.f*h);
  float id=floor(v*number);
  float spacing=fract(37.131f*id+.317f);
  float line=(id+.2f+.6f*spacing)/number;
  float side=2.f*line-1.f;
  float soft=noise*noise*noise*(.32f+1.25f*spacing*spacing);
  float satellite=step(4.f,branch);
  if(satellite>0.f) soft*=.23f;
  float strand=side+soft*(.72f+2.7f*j)/number;
  float color=fract(id*.618034f+gene);
  float z=.23f*strand;
  float2 p=float2(0.f,0.f);
  if(family==22){
    // Sweep an open bundle through alternating transverse shears. Folds
    // focus adjacent fibers into bright caustics without closing their ends.
    float x=(u-.5f)*5.8f;
    float m=1.25f+1.4f*h;
    float s=strand*(.33f+.22f*j);
    p=float2(x,s+.34f*sin(m*x+b+s*2.f)+.25f*sin(1.63f*x-.47f*t));
    p.x+=.63f*sin(p.y*3.1f+.65f*a+.23f*w);
    p.y+=.49f*sin(p.x*(1.45f+k)+.48f*t+s)+.26f*a;
    p.x+=.46f*sin(p.y*2.25f+p.x*1.24f+c);
    p.y+=.16f*sin(4.5f*p.x-1.5f*p.y+.31f*t);
    p.y+=.16f*side*cos(.74f*x+1.2f*s);
    p.x+=.21f*side*sin(1.9f*x+1.1f*s+.19f*t);
    p.y+=.14f*sin(.33f*t+2.8f*strand+1.3f*x);
    z+=.24f*cos(x*2.f+s);
    color=fract(floor(id/4.f)*.298f+.122f*id+gene);
  }else if(family==23){
    // Iterate a family of nested ellipses through an off-axis vortex.
    float r=.93f+.79f*strand+.084f*soft;
    if(branch<.5f && v>.54f)r=.94f+.115f*strand+.22f*soft;
    if(branch>3.5f)r=1.35f+.98f*strand+.035f*soft;
    float f=2.f+floor(h*4.f);
    float ripple=sin(f*ang+4.1f*strand+.33f*t);
    p=polar(ang)*r*float2(1.1f,.73f)+float2(.33f+.2f*a,-.17f);
    p+=polar(ang*(f+1.f)-strand*3.f+.46f*t)*(.052f+.13f*j);
    float2 d=p-float2(.12f*b+.17f,-.24f*c);
    p=rot((3.8f+1.65f*w)/(dot(d,d)+.62f))*d+float2(.22f*b,.18f*c);
    p.y+=.21f*sin(p.x*3.2f+strand+.41f*t);
    p+=.071f*polar(f*ang+strand*5.f+a)*sin(3.f*ang+strand*11.f+.3f*t);
    z=.25f*ripple+.21f*side;
    color=.19f+.81f*fract(.53f+id*.191f+gene);

    if(v>.54f && branch<.5f)color=.71f+.21f*sin(ang*2.f+strand*4.f+b);
  }else if(family==24){
    // Conjugate a contracting spiral by a fractional linear map. The
    // omitted inside of the generating annulus becomes a moving aperture.
    float group=floor(v*3.f);
    float q=fract(v*3.f);
    float width=.81f*soft+.15f*(q-.5f);
    float s=ang*2.47f;
    float r=(1.55f+width)*exp(-(.177f+.012f*b)*s);
    float2 center=polar(1.12f*group+.43f*a)*(.83f+.2f*cos(2.f*group+b));
    p=polar(s+.91f*group+.25f*t)*r+center;
    float2 pole=float2(.37f+.16f*h+.085f*a,.16f*c);
    p=cmul(p+pole,inv(float2(1.f,0.f)+cmul(p,pole*float2(1.f,-1.f))));
    p-=float2(.38f,.06f);
    p.x*=1.48f;
    color=.19f+.16f*fract(group*.39f)+.08f*sin(s)+.31f*abs(soft)+.62f*step(.93f,q);
    z=.2f*sin(s);
  }else if(family==25){
    // A kicked rotor. The same initial sheet can be a few clean folds
    // or a turbulent skein, depending on its conserved kick coefficients.
    p=float2((u-.5f)*5.6f,.52f*strand+.17f*sin(ang*2.f+b));
    for(int i=0;i<4;i++){
      if(i==3 && gene<.48f)break;
      float stepTime=.17f*t+float(i)*1.73f;
      p.y+=(.44f+.29f*h+.095f*w)*sin((2.7f+1.4f*j)*p.x+stepTime+.3f*a);
      p.x+=.53f*sin(2.9f*p.y-.38f*stepTime)+.1f*p.y;
    }
    p*=float2(.87f,.8f);
    p.y+=.19f*sin(3.1f*p.x+2.4f*strand+.21f*t);
    z=.24f*sin(3.f*p.y+a);
    color=fract(.22f*floor(line*7.f)+.174f*id+gene);
  }else if(family==26){
    // Logarithmic fans with self-similar satellite centers.
    float arm=floor(v*4.f);
    float spread=fract(v*4.f)-.5f;
    spread=mix(spread,(floor(spread*19.f)+.5f+soft*.33f)/19.f,.95f);
    float l=ang*(1.22f+.67f*h);
    float r=1.93f*exp(-l*(.20f+.042f*b));
    float offset=arm*1.57f+.19f*sin(arm*3.f+a);
    float2 center=polar(offset+.27f*t)*(.53f+.21f*b);
    p=center+r*polar(offset+l+.32f*t+spread*(.91f+.32f*c));
    p.y+=.18f*sin(2.5f*p.x+.45f*t);
    p.x+=.22f*sin(2.9f*p.y+b);
    p.x*=1.36f;
    color=fract(arm*.28f+.18f*spread+.21f*sin(9.f*spread)+.27f);
    z=.32f*cos(l+offset);
  }else if(family==27){
    // Inversions of a family of circles in three disjoint mirrors. Every
    // address names a chain of reflections, not an ornament on the image.
    float code=floor(125.f*v*v*v);
    float band=fract(125.f*v*v*v)-.5f;
    float i0=floor(fract(code*.618034f)*3.f);
    p=polar(i0*2.094f+.17f*t)*.79f+polar(ang)*(.59f+.16f*band+.024f*soft);
    float last=i0;
    for(int i=0;i<5;i++){
      if(code<1.f)break;
      float bit=code-2.f*floor(code*.5f);
      last=fract((last+1.f+bit)/3.f+.00001f)*3.f;
      float2 center=polar(2.094395f*last+.17f*t)*.79f;
      float2 d=p-center;
      p=center+d*(.48f+.15f*a+.06f*w)/max(.036f,dot(d,d));
      code=floor(code*.39f);
    }
    p=cmul(p+float2(.29f*c,.22f*b),inv(float2(1.f,0.f)+cmul(p,float2(.29f*c,-.22f*b))));
    p*=1.68f;
    color=fract(.32f*last+band*.16f+.32f*i0+.23f);
  }else if(family==28){
    // Parallel fibers of a warped torus projected obliquely.
    float f=2.f+floor(2.f*j), g=f+1.f+floor(1.99f*h);
    if(g==4.f||g==6.f)g+=1.f;
    float l=f*ang+.42f*strand+.21f*t;
    float v0=g*ang+strand*(1.38f+.54f*c)+.34f*t;
    float r=.91f+(.43f+.1f*a)*cos(v0);
    p=polar(l)*r;
    z=.56f*sin(v0);
    p.y=.64f*p.y+.64f*z;
    p.x+=.36f*sin(v0+l+.31f*b)+.21f*sin(3.f*l+strand+.23f*t);
    p.y+=.19f*sin(3.2f*p.x+b);
    p.x*=1.12f;
    color=fract(id*.073f+.47f*floor(id/5.f)+gene);
  }else{
    // A thin seed curve is copied down a random affine tree. Siblings
    // inherit position and color, but turn through different angles.
    float path=floor(v*v*64.f);
    float local=fract(v*v*64.f)-.5f;
    p=float2(1.42f*cos(ang),.43f*sin(ang+.26f*t)+.12f*local+.018f*soft);
    color=.18f+.18f*line;
    for(int i=0;i<6;i++){
      if(path<1.f)break;
      float branch=path-2.f*floor(path*.5f);
      float signSide=2.f*branch-1.f;
      p=rot(.34f*a+signSide*(.59f+.23f*j+.1f*w))*(p*float2(.82f,.63f));
      p+=float2(signSide*(.48f+.11f*c),.16f*b);
      color=color*.61f+branch*.39f;
      path=floor(path*.43f);
    }
    p.y+=.36f*sin(2.9f*p.x+b);
    p.x+=.29f*sin(2.4f*p.y+.4f*t);
  }
  // In a splice, alter the generating sheet itself. Every daughter
  // curve then inherits the changed geometry through its own return map.
  if(strength>0.f) p=mix(p,variation(p,splice,.18f*t),strength);
  if(satellite>0.f){
    // Branches share a parent curve but have different magnifications,
    // orientations and pigment histories. The weights are independent of time.
    if(branch<5.f){
      p=rot(-.78f+.44f*b)*(p*float2(.95f,1.21f))+float2(.26f*a,.17f);
      p.x+=.42f*sin(2.1f*p.y+1.7f*c);
      color=.45f*color+.48f;
    }else if(branch<6.f){
      float2 origin=float2(.44f+.27f*c,-.12f+.27f*a);
      float2 q=p-origin;
      p=origin+rot(.74f+.31f*a)*q*(.9f+.17f*h)/(.105f+dot(q,q));
      p.y+=.23f*cos(p.x*3.f+.2f*t);
      color=1.f-.79f*color;
    }else{
      p=rot(.82f+.54f*a)*(p*float2(1.38f,.81f))-float2(.27f,.36f*b);
      p+=.21f*sin(3.4f*p.yx+seed+.28f*t);
      color=fract(color+.37f);
    }
    z-=.29f;
  }
  // Give a handful of thin return paths the opposite end of the
  // gradient. These glints travel with the curve even under a lens.
  if(family==23 && branch>4.5f && v>.72f)color=.003f;
  if(family==25 && branch==4.f && v>.48f)color=.248f;
  if(family==24 && branch>4.5f)color=.976f;
  // An inherited optical transform deforms the whole family. Its discrete
  // topology is fixed for the lifetime of a flame. The pole moves smoothly.
  if(gene>.68f){
    float2 d=float2(.21f*a+.19f,.17f*b);
    p=cmul(p+d,inv(float2(1.f,0.f)+cmul(p,d*float2(1.f,-1.f))))-d;
  }else if(gene>.37f){
    float2 d=p-float2(.44f*b,.28f*a);
    p+=rot((.89f+1.14f*k)/(dot(d,d)+.53f))*d-d;
  }
  p=rot((.095f+.26f*w)*dot(p,p)/(1.f+.21f*dot(p,p)))*p;
  if(family==24){
    float aperture=.014f+.019f*j;
    p*=.84f+aperture/max(1e-9f,dot(p,p));
    p+=float2(-.63f+.22f*b,-.36f+.16f*a);
  }
  return float4(p,z,clamp(color,.002f,.998f));
}
// A small iterated function system over an incoming orbit or ribbon.
// The address chooses a path once. Only continuous coefficients move.
inline float4 compose(float3 pos,float value,float4 A,float4 B,float4 C,float4 graph,float draw,float t){
  float clockPhase=.21f*t+graph.w;
  float2 inputXY=pos.xy;
  int routeId=int(graph.y);
  float2 p=routeId==5 ? inputXY : variation(inputXY,A,clockPhase);
  float pigment=value;
  float skew=graph.z, drift=sin(.77f*clockPhase);
  if(routeId==0){
    p=variation(p,B,-.81f*clockPhase);
    p=variation(p,C,clockPhase+.75f);
  }else if(routeId==1){
    // Two children of a common ancestor. Each gets its own axis and tint.
    float branch=step(.5f+.18f*skew,draw);
    float signX=branch*2.f-1.f;
    p=variation(p,mix(B,C,branch),clockPhase+signX);
    p=rot(.45f*signX*skew)*p*.87f+signX*float2(.53f,.18f*drift);
    pigment=mix(value,branch,.33f);
  }else if(routeId==2){
    // Feed the result back through either of two contractions. Repeated
    // addresses draw miniatures at three scales inside the larger form.
    float code=floor(draw*draw*8.f);
    for(int i=0;i<3;i++){
      if(code<1.f)break;
      float bit=code-2.f*floor(.5f*code);
      float side=bit*2.f-1.f;
      p=variation(p,mix(B,C,bit),.68f*clockPhase+side);
      p=rot(side*(.7f+.52f*skew))*p*.64f+float2(.62f*side,.28f*drift);
      pigment=mix(pigment,bit,.22f);
      code=floor(.5f*code);
    }
  }else if(routeId==3){
    // Compile an alternating return word, then focus the result through C.
    float2 base=p;
    for(int i=0;i<3;i++){
      p=variation(p,i==1?A:B,clockPhase+float(i)*.83f);
      p=mix(p,base,.19f+.09f*skew);
    }
    p=variation(p,C,-.53f*clockPhase);
  }else if(routeId==4){
    // Reflect one branch between two maps.
    float branch=step(.5f,draw);
    p=variation(p,B,clockPhase*.71f);
    p.y=mix(p.y,-p.y,branch)+.26f*skew;
    p=variation(p,C,clockPhase+.6f);
    pigment=mix(value,1.f-value,.68f*branch);
  }else{
    // A has already entered the recurrence. Project the result of B
    // through C, retaining a portion of its original depth.
    p=variation(p,B,-clockPhase);
    p.y+=.22f*pos.z;
    p=variation(p,C,clockPhase*.75f);
  }
  float amount=graph.x;
  float lift=.24f*sin(1.89f*p.x-.75f*p.y+clockPhase)+.14f*skew;
  return float4(mix(inputXY,p,amount),pos.z+lift*amount,mix(value,pigment,amount));
}
inline float4 orbit(Lane lane, uint address, thread float2& tangent){
  int family=int(lane.model.x), symmetry=int(lane.model.y);
  float seed=lane.view.z;
  float t=lane.motion.x;
  float rotation=lane.motion.w;
  float w=lane.motion.y;
  float a=sin(.42f*t+seed), b=sin(.31f*t+seed*1.7f), c=cos(.253f*t+seed*.3f);
  // Reset for each orbit. No conditional branch may advance the RNG.
  uint state=address;
  float first=nextRandom(state)-.5f;
  float second=nextRandom(state)-.5f;
  float2 p=float2(first,second);
  float col=nextRandom(state), z=p.x;
  float phase=nextRandom(state)*6.283185f;
  Rotation r1=rot(.59f+.12f*a+.21f*w), r2=rot(-1.12f+.21f*b);
  float3 segment=float3(0.f);
  float strength=lane.graph.y==5.f?lane.graph.x:0.f;
  if(family>=22){
    // A jittered 1024 x 64 net spreads each page of 65536 samples
    // across arc position and ribbon ID. Stratify the return selection
    // across pages as well, with a different phase in each cell.
    uint n=address;
    uint column=((n&31u)<<5u)|((n>>11u)&31u);
    uint cell=(stripOf(n)<<10u)|((column*633u)&1023u);
    float u=(float(cell&1023u)+p.x+.5f)/1024.f;
    float v=(float(cell>>10u)+p.y+.5f)/64.f;
    uint band=((n>>16u)*5u+((cell*747796405u)>>27u))&7u;
    phase=(float(band)*6.283185f+phase)*.125f;
    float4 curve=filament(family,u,v,2.f*col-1.f,phase,t,seed,w,lane.view.w,lane.opA,strength);
    p=curve.xy;z=curve.z;col=curve.w;
    segment=float3(-p.y,p.x,.01f);
  }else{
    for(int i=0;i<16;i++){
      float q=nextRandom(state);
      float branch=fract(q*283.353f);
      float2 old=p;
      float oldZ=z;
      if (family==0){
        if(q<.57f){
          p=r1*p*.795f+float2(.406f+.059f*c,.015f*b);
          col=col*.86f+.021f;
        }else if(q<.90f){
          p=r2*float2(-p.x,p.y)*.594f-float2(.41f,.13f+.12f*a);
          p=rot(dot(p,p)*(.62f+.16f*b))*p;
          col=col*.62f+.35f;
        }else{
          p=inv(p-float2(1.31f,-.3f))*.59f+float2(.81f,-.22f);
          col=col*.35f+.27f;
        }
      }else if(family==1){
        if(q<.45f){
          p=inv(p+float2(1.27f+.14f*a,.13f*b))*.96f-float2(.6f,.04f);
          col=col*.81f+.13f;
        }else if(q<.91f){
          p=rot(2.401f+.07f*b)*p*.955f+float2(.21f,.06f);
          col=col*.91f+.015f;
        }else{
          p=julia(p-float2(.46f,.15f),branch)*.86f;
          col=.25f+.71f*col;
        }
      }else if(family==2){
        if(q<.54f){
          p=julia(p+float2(.62f+.13f*b,.04f*a),branch)*.738f;
          col=col*.52f+.04f;
        }else if(q<.93f){
          p=rot(1.1f+.14f*c+dot(p,p)*1.6f)*p*.88f+float2(.35f,.15f*a);
          col=col*.72f+.278f;
        }else{
          p=sin(p.yx*2.6f+.5f)*.86f;
          col=col*.72f+.14f;
        }
      }else if(family==3){
        if(q<.56f){
          p=rot(.378f+.046f*c)*p*.932f+float2(.23f,.07f*b);
          col=col*.88f+.1f;
        }else if(q<.9f){
          p=rot(.24f*a)*sin(p.yx*1.71f)*float2(.81f,.32f)+float2(.07f,.05f);
          col=col*.63f+.012f;
        }else{
          p=inv(p+float2(.85f,.2f))*1.13f;
          col=.13f+.72f*col;
        }
      }else if(family==4){
        if(q<.55f){
          p=rot(.62f+.067f*a)*p*.792f+float2(.382f,.02f*b);
          col=col*.8f+.014f;
        }else if(q<.91f){
          p=inv(p+float2(.85f+.12f*b,.42f))*float2(.62f,-.57f)-float2(.94f,.2f+.09f*c);
          col=col*.53f+.458f;
        }else{
          p=rot(-1.52f)*p.yx*.732f+float2(-.61f,.28f);
          col=col*.66f+.17f;
        }
      }else if(family==5){
        if(q<.55f){
          p=rot(.43f+.06f*c)*p*.868f-float2(.16f,.19f+.05f*a);
          col=col*.79f+.183f;
        }else if(q<.89f){
          p=float2(.89f*sin(1.9f*p.y+.6f*a),.52f*cos(p.x*2.f+.31f*b))+.08f*p;
          col=col*.51f+.024f;
        }else{
          p=inv(p+float2(1.15f,.3f))*.78f+float2(-.35f,.17f);
          col=col*.54f+.24f;
        }
      }else if(family==6){
        if(q<.36f){
          p=rot(.61f+.05f*a)*p*.842f+float2(.36f,.04f*b);
          col=col*.68f+.294f;
        }else if(q<.79f){
          p=rot(-1.62f+.22f*c)*p*.79f-float2(.63f,.11f*b);
          col=col*.75f+.021f;
        }else{
          p=float2(sin(1.8f*p.y+.38f*b),cos(p.x*.76f+.18f*a))*.83f;
          col=col*.58f+.146f;
        }
      }else if(family==7){
        if(q<.666f){
          p=cmul(p,p)*(.96f/(.74f+dot(p,p)))+float2(-.7f,.15f+.12f*a);
          col=col*.77f+.214f;
        }else if(q<.962f){
          p=rot(.6f+.18f*c)*p.yx+float2(.035f,.32f);
          col=col*.51f+.012f;
        }else{
          p=julia(p+.16f,branch);
          col=col*.79f+.11f;
        }
      }else if(family==8){
        if(q<.68f){
          p=rot(-.372f+.043f*b)*p*.898f+float2(.29f,.032f*a);
          col=col*.84f+.014f;
        }else if(q<.958f){
          p=(p.yx+float2(.3f,.2f))*float2(.46f,.64f);
          p=rot(1.84f*dot(p,p)+.4f*a)*p;
          col=col*.44f+.53f;
        }else{
          p=inv(p-float2(.28f,.64f))*.86f;
          col=col*.65f+.14f;
        }
      }else if(family==9){
        if(q<.59f){
          p=rot(.42f+.035f*a)*p*.872f+float2(.31f,.034f*b);
          col=col*.86f+.131f;
        }else if(q<.957f){
          p=rot(-.88f+.16f*b)*p*float2(.58f,.33f)-float2(.64f,.025f*a);
          p+=float2(.126f*c,.39f)*sin(3.1f*p.x+1.25f+.33f*b);
          col=col*.51f+.02f;
        }else{
          p=inv(p+float2(1.3f,.32f))*.89f;
          col=col*.47f+.22f;
        }
      }else if(family==10){
        if(q<.64f){
          p=rot(.498f+.025f*a)*p*.873f+float2(.32f,.062f*b);
          col=col*.84f+.016f;
        }else if(q<.945f){
          p=rot(-.78f+.2f*c)*p*float2(.818f,.19f)-float2(.38f,.025f*a);
          p=cmul(p,p)*.69f+float2(-.64f,.038f*b);
          col=col*.34f+.637f;
        }else{
          p=p.yx*float2(.66f,.69f)-float2(.74f,.04f);
          col=col*.7f+.13f;
        }
      }else if(family==11){
        if(q<.5f){
          p=rot(.71f+.06f*a)*p*.83f+float2(.36f,.025f*b);
          col=col*.85f+.139f;
        }else if(q<.933f){
          p=rot(-.55f+.035f*c)*p*.88f-float2(.27f,.03f*a);
          col=col*.7f+.018f;
        }else{
          p=float2(cos(p.y*2.f+a),sin(p.x*1.6f))*1.13f;
          col=col*.4f+.27f;
        }
      }else if(family==12){
        if(q<.635f){
          p=julia(p+float2(-.2f+.092f*b,.52f+.05f*a),branch)*.876f;
          col=col*.77f+.213f;
        }else if(q<.93f){
          p=inv(p+float2(1.16f,.05f))*float2(.46f,-.38f)-float2(.35f,.69f);
          col=col*.38f+.021f;
        }else{
          p=rot(-1.6f)*p*.81f+float2(.23f,.14f);
          col=col*.62f+.21f;
        }
      }else if(family==13){
        // A three-branch gasket on the base of the Hopf fibration.
        float k=floor(q*3.f);
        p=rot(.27f+.18f*a)*p*.308f+.76f*polar(2.094395f*k+.24f*b);
        col=col*.48f+.26f*k;
      }else if(family==14){
        // Linked vortices. z is fed back into the next planar branch.
        float k=floor(q*3.f);
        p=rot(2.094395f*k+.56f+.2f*a)*p;
        float2 u=rot(1.24f+.36f*b+.28f*p.y)*float2(p.x,z);
        p.x=u.x;
        z=u.y;
        p=.657f*p+float2(.47f,.105f*c);
        z=z*.52f+.205f*(k-1.f);
        col=col*.76f+.12f*k;
      }else if(family==15){
        // A twisted pair of helical contractions around a moving axis.
        float s=q<.5f?-1.f:1.f;
        p=rot(s*.67f+.41f*a)*p;
        float2 u=rot(1.25f+.23f*b)*float2(p.y,z);
        z=u.y*.685f+.43f*s;
        p=.693f*float2(p.x,u.x)+float2(.29f,-.12f*s);
        col=col*.68f+max(0.f,s)*.32f;
      }else if(family==16){
        // Three conformal maps of the disk form a circle packing.
        float k=floor(3.f*q);
        const float2 edge=float2(2.7320508f,0.f);
        p=rot(2.094395f*k)*cmul(float2(1.f,0.f)+.7320508f*p,inv(edge-p));
        col=mix(col,.5f*k,.34f);
      }else if(family==17){
        // Each address follows the torus knot, but the cross-section is
        // itself an iterated triangular braid.
        float k=floor(q*3.f);
        p=.46f*(rot(.84f+.17f*b)*p)+.54f*polar(2.094395f*k);
        col=.3f*col+.35f*k;
      }else if(family==18){
        // An oscillating strip of caustics, with a contracted sine feedback.
        float s=q<.5f?-1.f:1.f;
        p.x=.5f*(p.x+s);
        p.y=.43f*p.y+.43f*sin(4.f*p.x+a+1.25f*s)+.22f*sin(8.f*p.x+.6f*b);
        z=.58f*z+.42f*col;
        col=.62f*col+.19f*(s+1.f);
      }else if(family==19){
        // Cube sponge. Twenty addresses select 8 corners or 12 edge centers.
        float k=floor(q*20.f);
        float3 base=2.f*float3(fmod(k,2.f),fmod(floor(k*.5f),2.f),fmod(floor(k*.25f),2.f))-1.f;
        if(k>=8.f){
          base.z=0.f;
          if(k>=16.f)base=base.zxy;
          else if(k>=12.f)base=base.xzy;
        }
        p=p*.235f+base.xy*.58f;
        z=z*.235f+base.z*.42f;
        col=col*.54f+k*.024f;
      }else if(family==20){
        // A stem and two bending side shoots.
        if(q<.728f){
          p=rot(.08f*a+.048f)*p*float2(.713f,.855f)+float2(0.f,.158f);
          col=col*.9f+.084f;
        }else{
          float signSide=q<.864f?-1.f:1.f;
          p=rot(signSide*(.79f+.14f*b))*(p*float2(.397f,.47f)+float2(0.f,.486f));
          p.y-=.81f;
          col=.49f*col+.14f*step(0.f,signSide)+.024f;
        }
      }else{
        // Recursive elliptic orbits, bracketed by two spherical inversions.
        if(q<.67f){
          p=rot(.62f+.058f*a)*p*.904f+float2(.19f,.032f*b);
          col=col*.862f+.114f;
        }else if(q<.947f){
          p=cmul(float2(.62f,.13f),inv(p+float2(1.15f,.11f*b)))-float2(1.02f,.055f);
          col=col*.58f+.033f;
        }else{
          p=inv(p-float2(.43f,.26f))*.81f;
          col=col*.51f+.16f;
        }
      }
      // Replace two internal iterates. Subsequent contractions and
      // branch choices propagate this change down the attractor.
      if(strength>0.f && (i==10 || i==13)){
        p=mix(p,variation(p,lane.opA,.18f*t+float(i)),strength);
      }
      // A stable, signed area history. Two paths can cross in x/y and
      // still be separated by the direction of their last few turns.
      if(family<14) z=.7f*z+.30f*clamp(old.x*p.y-old.y*p.x,-1.f,1.f);
      segment=float3(p-old,1.32f*(z-oldZ));
    }
    if (family==11) p=inv(p+float2(.05f,.04f))*.66f;
    if (family==12) p=rot(2.5f*length(p)+.2f*a)*p;
    if(family==16){
      float2 d=float2(.32f*b,.35f*a);
      p=cmul(p+d,inv(float2(1.f,0.f)+cmul(p,d*float2(1.f,-1.f))));
      z=sin(length(p)*3.141593f)*.52f;
      col=.5f+.42f*sin(col*7.f+atan2(p.y,p.x)+c);
    }else if(family==17){
      float u=3.f*phase+.65f*a, v=2.f*phase+.3f*b;
      float2 section=rot(7.f*phase+.46f*t)*p*.16f+polar(u)*(.34f+.08f*c);
      p=polar(v)*(.89f+section.x);
      z=section.y;
      col=.58f*col+.21f+.20f*cos(phase+.31f*t);
    }else if(family==18){
      float k=phase*1.5f;
      float2 root=p;
      p.x=root.x*1.56f+.28f*sin(k+root.y*2.4f);
      p.y=root.y*.49f+.19f*sin(k*(1.33f+.06f*b)+6.f*root.x+a)+.28f*cos(3.8f*root.x-.56f*t);
      z=.38f*sin(phase+root.y*2.f)+.09f*b;
      col=.48f+.46f*sin(k+root.y+2.8f*root.x);
    }else if(family==19){
      p=rot(.18f*b*z)*p;
    }else if(family==20){
      p*=float2(1.1f,1.2f);
      z=.38f*sin(3.2f*p.y+.52f*t)*p.x;
      col+=.15f*sin(p.x*5.f+p.y*2.f);
    }else if(family==21){
      float2 pole=float2(.52f+.15f*c,.25f*b);
      p=cmul(p+pole,inv(float2(1.f,0.f)+cmul(p,pole*float2(1.f,-1.f))));
      z=.3f*col;
    }
  }
  float curl=family>=22?0.f:.42f+.18f*a+.8f*w;
  Rotation rotationMatrix=rot(dot(p,p)*curl+rotation);
  // Transport the orbit's last secant with the Jacobian of the swirl.
  segment.xy=rotationMatrix*(segment.xy+2.f*curl*dot(p,segment.xy)*float2(-p.y,p.x));
  p=rotationMatrix*p;
  if(family==3) {p=rot(.98f*sin(3.75f*length(p)+.32f*b))*p; p.x*=1.12f;}
  if(family<22){p.y*=.83f;segment.y*=.83f;}
  if(family==3 && nextRandom(state)<.5f) {p=-p;col=.96f-col;z=-z;}
  if(family<22)p*=1.13f;
  if(family<22 && lane.view.w>0.f){
    float g=lane.view.w;
    float power=smoothstep(.04f,.33f,g);
    float2 pole=float2(.28f*sin(11.f*g+.7f*b),.31f*cos(17.f*g-.7f*a));
    float2 q=p-pole;
    if(g>.72f){
      // Offset spherical inversion forms arcs and pockets of negative space.
      p=pole+q*(1.16f+.27f*c)/(.26f+dot(q,q));
      p.x+=.21f*sin(2.84f*p.y+b);
    }else if(g>.43f){
      p+=.28f*sin(3.7f*p.yx+7.f*g+.6f*a);
      p=rot(.43f*sin(2.15f*p.x+.54f*b))*p;
    }else{
      p+=power*(rot((1.12f+.57f*c)/(.37f+dot(q,q)))*q-q);
    }
    col=mix(col,.5f+.48f*sin(12.f*col+4.6f*g+.62f*b),.37f*power);
  }
  if(symmetry>1){
    if(nextRandom(state)<.5f){p.y=-p.y;segment.y=-segment.y;}
    Rotation radial=rot(6.283185f*floor(nextRandom(state)*float(symmetry))/float(symmetry));
    p=radial*p;
    segment.xy=radial*segment.xy;
  }
  float value=family>=22?col:clamp(.05f+col*.92f+.11f*sin(5.f*length(p)+b),0.f,1.f);
  float3 pos=float3(p,1.32f*z);
  if(family==13) {
    pos=fiber(p,phase,t*.26f+seed);
    // A fiber has a natural tangent independent of the address history.
    segment=fiber(p,phase+.005f,t*.26f+seed)-pos;
    value=.7f*col+.3f*abs(sin(phase+.3f*t));
  }
  if(lane.graph.x>0.f){
    float4 grown=compose(pos,value,lane.opA,lane.opB,lane.opC,lane.graph,phase/6.283186f,t);
    pos=grown.xyz;
    value=grown.w;
  }
  float depth=lane.space.x;
  if(depth>0.f){
    Rotation yaw=rot(lane.space.y+.51f*depth*a),pitch=rot(lane.space.z+.37f*depth*b);
    pos.z*=depth;
    segment.z*=depth;
    pos.xz=yaw*pos.xz;
    segment.xz=yaw*segment.xz;
    pos.yz=pitch*pos.yz;
    segment.yz=pitch*segment.yz;
    float eye=1.f-pos.z*.24f;
    pos.xy/=max(.46f,eye);
    if(eye>.46f)segment.xy+=pos.xy*.24f*segment.z;
  }else pos.z=0.f;
  pos.xy=pos.xy*lane.motion.z+lane.view.xy;
  tangent=segment.xy/max(1e-6f,length(segment.xy));
  return float4(pos,value);
}

struct Particle {
    float4 point;
    float2 axis;
    float width;
};

inline Particle trajectory(uint id, constant Frame& f) {
    // Each 32-sample packet migrates together. Most packets only need one orbit.
    uint state = (id >> 5u) ^ 0xa511e9b3u;
    uint address = id + uint(f.canvas.z) * 19785664u;
    bool ribbons = f.a.model.x >= 22.f && f.b.model.x >= 22.f;
    float order = ribbons ? departure(address) : nextRandom(state);
    float span = f.a.model.x == f.b.model.x ? .46f : .205f;
    float start = (1.f - span) * order;
    float t = smoothstep(start, start + span, f.canvas.w);
    float2 axis, other;
    float4 p;
    if (t >= 1.f) {
        p = orbit(f.b, address, axis);
    } else {
        p = orbit(f.a, address, axis);
        if (t > 0.f) {
            float4 q = orbit(f.b, address, other);
            float2 d = p.xy - q.xy;
            float split = dot(d, d);
            p = mix(p, q, t);
            p.xy *= 1.f + .64f*t*(1.f-t)*split/(split+.55f);
            axis = mix(axis, other, t);
        }
    }
    float r = mix(f.a.space.w, f.b.space.w, t);
    float depth = clamp(p.z, -1.6f, 1.6f);
    float width = r > 0.f ? clamp((r + 1.5f)*f.canvas.y*(1.f + .25f*depth), 2.f, 14.f) : 1.f;
    float2 major = length(axis) > .0001f ? normalize(axis)*float2(1.f,-1.f) : float2(1.f,0.f);
    return {p, major, width};
}

#ifndef __METAL_VERSION__
#undef thread
#undef constant
#undef float2
#undef float3
#undef float4
#endif
