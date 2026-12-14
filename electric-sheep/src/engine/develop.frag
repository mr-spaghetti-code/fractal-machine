#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D src, localSource;
uniform float amount,localGain;
uniform vec4 localView,field;
uniform vec2 offset;
mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
uniform float norm, glow, exposure, hue, shift, fold, aspect, density;
uniform vec3 ramp[5];
vec3 paint(float x){
  x=clamp(x,0.,.999)*4.;
  int i=int(x);
  return mix(ramp[i],ramp[i+1],smoothstep(0.,1.,fract(x)));
}
vec3 develop(vec2 coord){
  vec2 v=textureLod(src,coord,0.).rg;
  vec2 n=textureLod(src,coord,1.).rg;
  vec2 l=textureLod(src,coord,2.4).rg;
  vec2 m=textureLod(src,coord,3.8).rg;
  vec2 f=textureLod(src,coord,5.2).rg;
  vec2 d=mix(.07*v+.33*n+.60*l,.42*v+.35*n+.23*l,density);
  float index=(d.g+.38*m.g)/max(.00001,d.r+.38*m.r);
  vec3 ink=paint(index);
  float e=exposure*norm;
  float lightness=log2(1.+max(0.,d.r*e));
  vec3 light=ink*lightness*.345 + .0072*pow(lightness,2.52);
  light+=glow*(.35*paint(m.g/max(.0001,m.r))*log(1.+sqrt(m.r*e)*1.6)+.23*paint(f.g/max(.0001,f.r))*log(1.+sqrt(f.r*e)*1.6));
  return 1.-exp(-light*1.19);
}
void main(){
  vec2 coord=uv;
  if(fold>=2.){
    vec2 p=(uv-.5)*vec2(aspect,1);
    float a=6.283185/fold;
    float phi=abs(mod(atan(p.y,p.x)+.5*a,a)-.5*a);
    coord=.5+length(p)*vec2(cos(phi)/aspect,sin(phi));
  }
  vec3 c=develop(coord);
  if(shift>0.){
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
  color=vec4(max(vec3(0.),c)+vec3(.005,.004,.011),1);
}
