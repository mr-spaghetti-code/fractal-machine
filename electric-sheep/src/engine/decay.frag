#version 300 es
precision highp float;
out vec4 color;
uniform float decay;
void main(){ color=vec4(0,0,0,decay); }
