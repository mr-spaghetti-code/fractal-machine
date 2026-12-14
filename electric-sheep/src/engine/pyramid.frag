#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source;
uniform vec2 stepSize;
uniform int operation;

// The 5-tap low-pass (four bilinear texels plus a central sample)
// prevents single flashing particles from aliasing into large halos.
vec3 soften(vec2 s) {
  vec2 t=vec2(s.x,-s.y);
  return .25*texture(source,uv).rgb
    +.1875*(texture(source,uv+s).rgb+texture(source,uv-s).rgb
      +texture(source,uv+t).rgb+texture(source,uv-t).rgb);
}
void main(){
  vec3 c=soften(stepSize);
  if(operation==0){
    // Soft knee on the max channel keeps saturated blue and red filaments.
    float brightness=max(c.r,max(c.b,c.g));
    c*=smoothstep(.19,.86,brightness);
  }
  // The upward passes accumulate into the previous level with GL blending.
  color=operation==2?vec4(c*.68,.68):vec4(c,1.);
}
