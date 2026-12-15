#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D src, localSource;
uniform float amount,localGain;
uniform vec4 localView,field;
uniform vec2 offset;
mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
uniform float norm, glow, exposure, hue, shift, aspect, density, fibers;
uniform vec3 ramp[5];
uniform vec3 folds;
vec3 paint(float x){
  x=clamp(x,0.,.999)*4.;
  int i=int(x);
  return mix(ramp[i],ramp[i+1],smoothstep(0.,1.,fract(x)));
}
// Hardware linear taps in pairs reconstruct a cubic B-spline. Filtering
// the histogram *before* tone mapping avoids square halos around sparse
// strands, which are otherwise visible in the coarsest mip levels.
vec2 soften(vec2 coord,int level){
  vec2 size=vec2(textureSize(src,level));
  vec2 scaled=coord*size-.5;
  vec2 s=fract(scaled),j=floor(scaled),r=1.-s;
  vec2 a=r*r*r/6.,d=s*s*s/6.;
  vec2 k=a+(4.-6.*s*s+3.*s*s*s)/6.;
  vec2 lo=(j+.5-a/k)/size;
  vec2 hi=(j+1.5+d/(1.-k))/size;
  float l=float(level);
  return mix(mix(textureLod(src,hi,l).rg,textureLod(src,vec2(lo.x,hi.y),l).rg,k.x),
    mix(textureLod(src,vec2(hi.x,lo.y),l).rg,textureLod(src,lo,l).rg,k.x),k.y);
}
vec3 develop(vec2 coord){
  vec2 v=textureLod(src,coord,0.).rg;
  vec2 n=textureLod(src,coord,1.).rg;
  vec2 l=textureLod(src,coord,2.4).rg;
  vec2 m=soften(coord,4);
  vec2 f=soften(coord,5);
  vec2 d=mix(.07*v+.33*n+.60*l,.42*v+.35*n+.23*l,density);
  if(fibers>0.){
    // Use the local sample count to distinguish sparse light
    // from a well-sampled ridge. A narrow kernel keeps the latter sharp.
    vec2 smoothMass=soften(coord,1);
    float edge=smoothstep(2.,11.,smoothMass.r);
    vec2 core=soften(coord,0);
    vec2 ribbon=mix(.03*core+.49*smoothMass+.48*l,
                    .48*core+.41*smoothMass+.11*l,edge);
    d=mix(d,ribbon,fibers);
  }
  // Keep a bright fiber's pigment separate from its surrounding bloom.
  float bleed=mix(.38,.078,fibers);
  float index=(d.g+bleed*m.g)/max(.00001,d.r+bleed*m.r);
  vec3 ink=paint(index);
  float e=exposure*norm;
  float lightness=log2(1.+max(0.,d.r*e));
  vec3 light=ink*lightness*.345 + .0072*pow(lightness,2.52);
  light+=glow*(.35*paint(m.g/max(.0001,m.r))*log(1.+sqrt(m.r*e)*1.42)+.23*paint(f.g/max(.0001,f.r))*log(1.+sqrt(f.r*e)*1.42));
  return 1.-exp(-light*1.19);
}
vec3 renderFilm(float fold){
  vec2 coord=uv;
  if(fold>=2.){
    vec2 p=(uv-.5)*vec2(aspect,1);
    float a=6.283185/fold;
    float phi=abs(mod(atan(p.y,p.x)+.5*a,a)-.5*a);
    coord=.5+length(p)*vec2(cos(phi)/aspect,sin(phi));
  }
  vec3 c=amount>=1.?vec3(0.):develop(coord);
  if(shift>0.&&amount<1.){
    vec2 delta=vec2(shift*.027,0.);
    c.rb=vec2(develop(coord-delta).r,develop(coord+delta).b);
  }
  if(amount>0.){
    vec2 p=(coord-.5)*vec2(aspect,1.)-offset*.5;
    vec2 q=p-field.xy*.5;
    p=field.xy*.5+rotate(-field.z*field.w*exp(-dot(q,q)*7.44))*q;
    p=rotate(-localView.z-localView.w*dot(p,p)*1.65)*p/localView.y;
    vec2 tex=.5+p*vec2(1.,-localView.x)/min(aspect,localView.x);
    vec3 local=texture(localSource,tex).rgb;
    if(shift>0.)local.rb=vec2(texture(localSource,tex-vec2(shift*.03,0.)).r,texture(localSource,tex+vec2(shift*.03,0.)).b);
    c=mix(c,local*localGain,amount);
  }
  if(hue!=0.){
    vec3 axis=vec3(.57735027);
    c=c*cos(hue)+cross(axis,c)*sin(hue)+axis*dot(c,axis)*(1.-cos(hue));
  }
  return c;
}
void main(){
  vec3 c=renderFilm(folds.x);
  if(folds.z>0. && folds.x!=folds.y)
    c=mix(c,renderFilm(folds.y),folds.z);
  color=vec4(max(vec3(0.),c)+vec3(.005,.004,.011),1);
}
