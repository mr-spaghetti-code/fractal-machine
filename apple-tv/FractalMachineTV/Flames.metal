#include "Color.h"

struct Splat {
    float4 position [[position]];
    float size [[point_size]];
    float2 axis;
    float2 ink;
    float width;
};

vertex Splat emit(uint id [[vertex_id]], constant Frame& f [[buffer(0)]]) {
    Particle p = trajectory(id,f);
    float w = exp(.56f*clamp(p.point.z,-1.6f,1.6f));
    float4 position = float4(p.point.x/f.canvas.x, p.point.y, .5f, 1.f);
    return {position, p.width, p.axis, float2(w,w*p.point.w), p.width};
}

fragment half4 deposit(Splat s [[stage_in]], float2 uv [[point_coord]]) {
    float weight = 1.f;
    if (s.width>1.f) {
        float2 q=uv-.5f;
        float ratio=min(3.2f,1.f+max(0.f,s.width-2.f)*.28f);
        float2 e=float2(dot(q,s.axis),dot(q,float2(-s.axis.y,s.axis.x))*ratio);
        weight=exp(-18.f*dot(e,e))*5.85f*ratio/(s.width*s.width);
    }
    return half4(half2(weight*s.ink),0.h,1.h);
}

struct Quad { float4 position [[position]]; float2 uv; };
vertex Quad fullScreen(uint id [[vertex_id]]) {
    float2 p = float2((id<<1u)&2u, id&2u);
    return {float4(p*float2(2,-2)+float2(-1,1), .5f, 1.f), p};
}

fragment half4 decay(constant Frame& f [[buffer(0)]]) {
    return half4(f.light.x);
}

constexpr sampler linearMip(coord::normalized, address::clamp_to_edge, filter::linear, mip_filter::linear);
inline float2 readAt(texture2d<half> src, float2 uv, float lod) {
    return float2(src.sample(linearMip,uv,level(lod)).xy);
}

// Two bilinear tap pairs along each axis reconstruct a cubic B-spline.
// Coarse levels need this filtering to keep their glow free of grid lines.
inline float2 diffuse(texture2d<half> src, float2 uv, uint lod) {
    float2 size=float2(src.get_width(lod), src.get_height(lod));
    float2 scaled=uv*size-.5f, s=fract(scaled), j=floor(scaled), r=1.f-s;
    float2 a=r*r*r/6.f, d=s*s*s/6.f;
    float2 k=a+(4.f-6.f*s*s+3.f*s*s*s)/6.f;
    float2 lo=(j+.5f-a/k)/size, hi=(j+1.5f+d/(1.f-k))/size;
    return mix(mix(readAt(src,hi,lod),readAt(src,float2(lo.x,hi.y),lod),k.x),
               mix(readAt(src,float2(hi.x,lo.y),lod),readAt(src,lo,lod),k.x),k.y);
}

inline float3 shade(texture2d<half> src, float2 uv, constant Frame& f) {
    float2 v=readAt(src,uv,0.f), n=readAt(src,uv,1.f), l=readAt(src,uv,2.4f);
    float2 d=mix(.07f*v+.33f*n+.60f*l,.42f*v+.35f*n+.23f*l,f.light.y);
    float fibers = filamentWeight(f);
    if (fibers > 0.f) d=mix(d,filterRibbon(diffuse(src,uv,0),diffuse(src,uv,1),l),fibers);
    return develop(d,diffuse(src,uv,4),diffuse(src,uv,5),f);
}

fragment half4 presentFlame(Quad q [[stage_in]], texture2d<half> src [[texture(0)]],
                            constant Frame& f [[buffer(0)]]) {
    float3 c=shade(src,folded(q.uv,f.a.model.z,f.canvas.x),f);
    if(f.a.model.z!=f.b.model.z && f.canvas.w>0.f)
        c=mix(c,shade(src,folded(q.uv,f.b.model.z,f.canvas.x),f),f.canvas.w);
    return half4(half3(c)+half3(.005h,.004h,.011h),1.h);
}
