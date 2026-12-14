#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source, halo, streak, previous;
uniform vec3 light;  // bloom, flare, echo
uniform vec3 lens;   // ripple, prism, mirror
uniform vec2 accent; // musical exposure and mirror axis
uniform vec3 touch;  // gesture in aspect-corrected image space
uniform vec3 score;  // intensity, transients, anticipation
uniform float clock, aspect;

// Reflect overscan instead of smearing the outermost pixels under a lens.
vec2 border(vec2 p){return 1.-abs(1.-abs(p));}
vec3 optics(vec2 p){
  vec2 coord=border(.5+p/vec2(aspect,1.));
  vec3 base=texture(source,coord).rgb;
  if(lens.y>0.){
    vec2 delta=p/vec2(aspect,1.)*lens.y*(.051+.033*dot(p,p)+.032*score.y);
    vec3 red=texture(source,border(coord+delta)).rgb;
    vec3 gold=texture(source,border(coord+.52*delta)).rgb;
    vec3 blue=texture(source,border(coord-delta)).rgb;
    vec3 cyan=texture(source,border(coord-.52*delta)).rgb;
    // Overlapping spectral lobes keep the center sharp and avoid pure
    // RGB outlines when zooming through the ends of the image.
    base=base*vec3(.11,.54,.11)+red*vec3(.55,0.,0.)
      +gold*vec3(.34,.23,0.)+blue*vec3(0.,0.,.55)+cyan*vec3(0.,.23,.34);
  }
  if(light.z>0.){
    vec3 trace=texture(previous,coord).rgb;
    base+=light.z*.93*max(vec3(0.),trace-base);
  }
  vec3 spill=vec3(0.);
  if(light.x>0.){
    vec3 blur=texture(halo,coord).rgb;
    spill+=light.x*1.68*blur*(.95+.28*score.x);
  }
  if(light.y>0.){
    vec3 glint=texture(streak,coord).rgb;
    spill+=light.y*(3.1+.73*score.z+.92*score.y)*glint*vec3(.82,.92,1.13);
  }
  // Exponential roll-off leaves room for highlights as the score builds.
  return 1.-(1.-base)*exp(-spill);
}
void main(){
  vec2 p=(uv-.5)*vec2(aspect,1.);
  // A live or recorded stroke moves the source of the pressure front
  // and acts like the hinge of a folding mirror. Ease back on release.
  float weight=smoothstep(0.,1.,touch.z);
  vec2 hinge=touch.xy*weight;
  if(lens.x>0.){
    // Launch a train of smooth, concentric pressure fronts on the beat.
    vec2 radial=p-hinge;
    float radius=length(radial);
    float wave=(4.3*radius-clock)*6.283185;
    float pressure=sin(wave)*(.62+.38*cos(wave))+.18*sin(2.*wave);
    float amplitude=lens.x*(.035+.029*score.y+.008*score.x);
    p+=radial*amplitude*pressure/(radius+.081);
  }
  vec3 c=optics(p);
  if(lens.z>0.){
    vec2 normal=normalize(vec2(1.,2.3*hinge.y));
    if(accent.y>.5)normal=normal.yx;
    vec2 folded=p-2.*dot(p-.55*hinge,normal)*normal;
    vec3 reflected=optics(folded);
    vec3 pair=.88*max(c,reflected)+.12*min(c,reflected);
    c=mix(c,pair,lens.z);
  }
  // Photographic exposure of the luminous filaments. Keep deep blacks
  // and the flame's chroma intact instead of laying a white frame over it.
  if(accent.x>0.){
    float intensity=max(c.r,max(c.g,c.b));
    float edge=smoothstep(.025,.26,intensity);
    vec3 glow=1.-exp(-accent.x*(3.5*c+.46*intensity));
    c+=(1.-c)*glow*edge;
  }
  color=vec4(c,1.);
}
