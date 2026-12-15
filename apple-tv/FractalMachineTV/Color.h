#pragma once
#include "FlameMath.h"

#ifdef __METAL_VERSION__
#define READ_FRAME constant
#else
#define READ_FRAME const
using std::exp;
using std::log;
using std::log2;
using std::pow;
inline float3 exp(float3 a) { return {exp(a.x),exp(a.y),exp(a.z)}; }
inline float3 cross(float3 a,float3 b){ return a.yzx*b.zxy-a.zxy*b.yzx; }
#endif

inline float2 folded(float2 uv, float count, float aspect) {
    if (count < 2.f) return uv;
    float2 p = uv - .5f;
    p.x *= aspect;
    p.y = -p.y;
    float period = 6.2831853f/count;
    float a = abs(fract(atan2(p.y,p.x)/period+.5f)-.5f)*period;
    float2 q = polar(a)*length(p);
    q.x /= aspect;
    q.y = -q.y;
    return .5f + q;
}

inline float3 paint(float x, READ_FRAME Frame& f) {
    x = clamp(x,0.f,.999f)*4.f;
    int i = int(x);
    return mix(f.stops[i].xyz, f.stops[i+1].xyz, smoothstep(0.f,1.f,fract(x)));
}

inline float3 glow(float2 samplePair, float gain, READ_FRAME Frame& f) {
    return paint(samplePair.y/max(.0001f,samplePair.x), f)*log(1.f+sqrt(samplePair.x*gain)*1.42f);
}

inline float filamentWeight(READ_FRAME Frame& f) {
    return mix(step(22.f,f.a.model.x),step(22.f,f.b.model.x),f.canvas.w);
}

inline float2 filterRibbon(float2 core, float2 nearField, float2 wide) {
    float edge = smoothstep(2.f,11.f,nearField.x);
    return mix(.03f*core+.49f*nearField+.48f*wide,
               .48f*core+.41f*nearField+.11f*wide, edge);
}

// The two channels store mass and mass-weighted tint. Filter these together
// before dividing, so faint threads don't turn into colored rectangles.
inline float3 develop(float2 d, float2 mid, float2 farField, READ_FRAME Frame& f) {
    float e = f.film.x*f.film.w;
    float fibers = filamentWeight(f);
    float bleed = mix(.38f,.078f,fibers);
    float index = (d.y+bleed*mid.y)/max(.00001f,d.x+bleed*mid.x);
    float y = log2(1.f+max(0.f,d.x*e));
    float3 light = paint(index,f)*y*.345f + .0072f*pow(y,2.52f);
    light += f.film.y*(.35f*glow(mid,e,f)+.23f*glow(farField,e,f));
    float3 c = 1.f-exp(-light*1.19f);
    float3 axis = {.57735027f,.57735027f,.57735027f};
    float a = cos(f.film.z);
    return c*a + cross(axis,c)*sin(f.film.z) + (c.x+c.y+c.z)*((1.f-a)/3.f);
}
#undef READ_FRAME
