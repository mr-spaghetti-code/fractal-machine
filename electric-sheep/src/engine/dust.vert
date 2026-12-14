#version 300 es
precision highp float;
precision highp int;
uniform float time, pixel, aspect, pulse;
uniform vec4 lens;
out vec4 tone;
float rand(uint n){
  n^=n>>16u; n*=0x7feb352du; n^=n>>15u; n*=0x846ca68bu; n^=n>>16u;
  return float(n)/4294967296.;
}
void main(){
  uint k=uint(gl_VertexID)*4u+1u;
  float z=fract(rand(k+1u)+time*.009);
  float a=6.2831853*rand(k)+.012*time;
  float r=(.18+1.54*sqrt(rand(k+2u)))/(.43+z);
  vec2 p=vec2(cos(a),sin(a))*r;
  float d=length(p-lens.xy);
  p+=lens.z*exp(-2.*d*d)*.61*vec2(lens.y-p.y,p.x-lens.x);
  float flash=pow(rand(k+3u),7.);
  float intensity=(.09+.5*flash)*sin(z*3.14159)*(.74+.26*sin(time*.97+float(k)));
  tone=vec4(mix(vec3(.88,.68,.52),vec3(.51,.65,1.),rand(k+2u)),intensity*(1.+pulse));
  gl_Position=vec4(p/vec2(aspect,1.),0.,1.);
  gl_PointSize=max(1.,(1.1+flash*2.7)*pixel);
}
