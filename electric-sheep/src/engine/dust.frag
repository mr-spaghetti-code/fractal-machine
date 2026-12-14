#version 300 es
precision highp float;
in vec4 tone;
out vec4 color;
void main(){
  vec2 q=gl_PointCoord-.5;
  color=tone*exp(-10.*dot(q,q));
}
