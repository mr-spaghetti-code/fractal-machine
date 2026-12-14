#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source, previous;
uniform vec4 transport; // spiral angle, inverse magnification, decay, aspect

void main(){
  vec2 axis=vec2(transport.w,1.);
  float c=cos(transport.x),s=sin(transport.x);
  vec2 q=mat2(c,s,-s,c)*((uv-.5)*axis*transport.y)/axis+.5;
  vec3 old=texture(previous,q).rgb*transport.z;
  // Suppress edge streaks and the residual floor from 8-bit rounding.
  vec2 edge=min(q,1.-q);
  old=old*smoothstep(0.,.048,min(edge.x,edge.y))-.002;
  vec3 now=texture(source,uv).rgb;
  // A decaying peak hold avoids clipping static bright points as the echo
  // recirculates. The echo is formed from the clean mix, never from bloom.
  color=vec4(max(old,now),1.);
}
