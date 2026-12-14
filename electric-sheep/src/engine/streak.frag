#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source;
uniform vec2 stepSize;

uniform bool extract;
vec3 glint(vec2 p){
  vec3 c=texture(source,p).rgb;
  if(!extract)return c;
  float value=.32*max(c.r,max(c.b,c.g))+.68*dot(c,vec3(.28,.46,.26));
  return c*smoothstep(.32,.9,value);
}
void main(){
  // A progressively stretched horizontal kernel. Three passes turn
  // isolated light sources into long, thin anamorphic streaks.
  vec3 outColor=glint(uv)*.24;
  for(int i=1;i<5;i++){
    vec2 offset=stepSize*float(i);
    float weight=.18-.034*float(i);
    outColor+=weight*(glint(uv+offset)+glint(uv-offset));
  }
  color=vec4(outColor,1.);
}
