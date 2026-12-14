#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D leftDeck,rightDeck;
uniform int blendMode;
uniform float fader,master;
void main(){
  vec3 a=texture(leftDeck,uv).rgb;
  vec3 b=texture(rightDeck,uv).rgb;
  float t=fader;
  vec3 c=mix(a,b,t);
  if(blendMode>1){
    vec3 m=1.-(1.-a)*(1.-b);
    if(blendMode==3)m=abs(a-b);
    if(blendMode==4)m=min(vec3(1.),a+b);
    c=mix(c,m,1.-abs(2.*t-1.));
  }
  color=vec4(c*master,1.);
}
