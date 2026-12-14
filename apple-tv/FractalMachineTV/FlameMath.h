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
    float4 view;    // offset, seed, reserved
    float4 model;   // family, symmetry, kaleidoscope count, reserved
};

struct Frame {
    Lane a, b;
    float4 canvas;  // aspect, sample scale, tick, transition
    float4 film;    // exposure, bloom, hue, inverse density
    float4 light;   // history retention, density, dust time, brilliance
    float4 stops[5];
};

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
  float curl=.42f+.18f*a+.8f*w;
  Rotation rotationMatrix=rot(dot(p,p)*curl+rotation);
  // Transport the orbit's last secant with the Jacobian of the swirl.
  segment.xy=rotationMatrix*(segment.xy+2.f*curl*dot(p,segment.xy)*float2(-p.y,p.x));
  p=rotationMatrix*p;
  if(family==3) {p=rot(.98f*sin(3.75f*length(p)+.32f*b))*p; p.x*=1.12f;}
  p.y*=.83f;segment.y*=.83f;
  if(family==3 && nextRandom(state)<.5f) {p=-p;col=.96f-col;z=-z;}
  p*=1.13f;
  if(symmetry>1){
    if(nextRandom(state)<.5f){p.y=-p.y;segment.y=-segment.y;}
    Rotation radial=rot(6.283185f*floor(nextRandom(state)*float(symmetry))/float(symmetry));
    p=radial*p;
    segment.xy=radial*segment.xy;
  }
  float value=clamp(.05f+col*.92f+.11f*sin(5.f*length(p)+b),0.f,1.f);
  float3 pos=float3(p,1.32f*z);
  if(family==13) {
    pos=fiber(p,phase,t*.26f+seed);
    // A fiber has a natural tangent independent of the address history.
    segment=fiber(p,phase+.005f,t*.26f+seed)-pos;
    value=.7f*col+.3f*abs(sin(phase+.3f*t));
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
    float order = nextRandom(state);
    float span = f.a.model.x == f.b.model.x ? .46f : .205f;
    float start = (1.f - span) * order;
    float t = smoothstep(start, start + span, f.canvas.w);
    uint address = id + uint(f.canvas.z) * 19785671u;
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
