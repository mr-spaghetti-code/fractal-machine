#version 300 es
precision highp float;
precision highp int;

// Each lane describes one independent IFS. During a morph both lanes
// consume the same random address, including the Julia root decisions.
uniform vec4 motion[2]; // phase, swirl, magnification, angle
uniform vec4 space[2];  // lift, yaw, pitch, Gaussian diameter
uniform vec4 view[2];   // pan.xy, seed, breathing
uniform ivec2 model[2]; // transform family, order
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
vec4 orbit(int lane,out vec2 tangent){
  int family=model[lane].x, symmetry=model[lane].y;
  float seed=view[lane].z;
  float t=motion[lane].x;
  float rotation=motion[lane].w;
  float w=motion[lane].y;
  float a=sin(.42*t+seed), b=sin(.31*t+seed*1.7), c=cos(.253*t+seed*.3);
  // Reset for each orbit. No conditional branch may advance the RNG.
  state=uint(gl_VertexID)+tick*19785671u;
  vec2 p=vec2(rand()-.5,rand()-.5);
  float col=rand(), z=p.x;
  float phase=rand()*6.283185;
  mat2 r1=rot(.59+.12*a+.21*w), r2=rot(-1.12+.21*b);
  vec3 segment=vec3(0);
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
      p=.46*rot(.84+.17*b)*p+.54*polar(2.094395*k);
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
  float curl=.42+.18*a+.8*w;
  mat2 rotationMatrix=rot(dot(p,p)*curl+rotation);
  // Transport the orbit's last secant with the Jacobian of the swirl.
  segment.xy=rotationMatrix*(segment.xy+2.*curl*dot(p,segment.xy)*vec2(-p.y,p.x));
  p=rotationMatrix*p;
  if(family==3) {p=rot(.98*sin(3.75*length(p)+.32*b))*p; p.x*=1.12;}
  p.y*=.83;segment.y*=.83;
  if(family==3 && rand()<.5) {p=-p;col=.96-col;z=-z;}
  p*=1.13;
  if(symmetry>1){
    if(rand()<.5){p.y=-p.y;segment.y=-segment.y;}
    mat2 radial=rot(6.283185*floor(rand()*float(symmetry))/float(symmetry));
    p=radial*p;
    segment.xy=radial*segment.xy;
  }
  float value=clamp(.05+col*.92+.11*sin(5.*length(p)+b),0.,1.);
  vec3 pos=vec3(p,1.32*z);
  if(family==13) {
    pos=fiber(p,phase,t*.26+seed);
    // A fiber has a natural tangent independent of the address history.
    segment=fiber(p,phase+.005,t*.26+seed)-pos;
    value=.7*col+.3*abs(sin(phase+.3*t));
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
  if(route==2){
    // Most addresses retain a crisp endpoint while a thin band of them
    // moves. No common camera transform is applied to the two orbits.
    state=uint(gl_VertexID)^0xa511e9b3u;
    float order=rand();
    vec2 leftAxis,rightAxis;
    vec4 left=orbit(0,leftAxis), right=orbit(1,rightAxis);
    float span=model[0].x==model[1].x?.46:.205;
    float start=(1.-span)*order;
    float travel=smoothstep(start,start+span,morph);
    point=mix(left,right,travel);
    // Limited radial compensation for variance lost when unrelated
    // samples interpolate through the center. Equal points stay fixed.
    vec2 delta=left.xy-right.xy;
    float split=dot(delta,delta);
    point.xy*=1.+.64*travel*(1.-travel)*split/(split+.55);
    radius=mix(space[0].w,space[1].w,travel);
    direction=mix(leftAxis,rightAxis,travel);
  }else{
    point=orbit(route,direction);
    radius=space[route].w;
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
