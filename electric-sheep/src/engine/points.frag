#version 300 es
precision highp float;
uniform float dose;
in float tint;
in float energy;
flat in float diameter;
flat in vec2 axis;
out vec4 color;
void main(){
  float weight=energy*dose;
  if(diameter>1.){
    vec2 q=gl_PointCoord-.5;
    // Normalize by the projected Gaussian area. Near splats have more
    // coverage, without a brightness jump when changing output size.
    float ratio=min(3.2,1.+max(0.,diameter-2.)*.28);
    vec2 ellipse=vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x))*ratio);
    weight*=exp(-18.*dot(ellipse,ellipse))*5.85*ratio/(diameter*diameter);
  }
  color=vec4(1,tint,0,1)*weight;
}
