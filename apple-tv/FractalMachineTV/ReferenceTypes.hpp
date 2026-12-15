// Clang's vector swizzles let the CPU preview use exactly the Metal orbit code.
#pragma once
#include <cmath>
#include <algorithm>
#include <cstdint>
using uint = uint32_t;
using float2 = float __attribute__((ext_vector_type(2)));
using float3 = float __attribute__((ext_vector_type(3)));
using float4 = float __attribute__((ext_vector_type(4)));
using std::exp;
using std::sin;
using std::cos;
using std::atan2;
using std::fmod;
using std::abs;
using std::sqrt;
using std::floor;
using std::max;
using std::min;
struct Rotation {
    float2 a, b;
    Rotation(float2 x, float2 y) : a(x), b(y) {}
    float2 operator*(float2 v) const { return a*v.x+b*v.y; }
};
inline float dot(float2 a, float2 b) {return a.x*b.x+a.y*b.y;}
inline float length(float2 v) {return sqrt(dot(v,v));}
inline float2 normalize(float2 v) {return v/length(v);}
inline float rsqrt(float v) {return 1.f/sqrt(v);}
inline float fract(float v) {return v-floor(v);}
inline float step(float edge,float v) {return v>=edge ? 1.f : 0.f;}
inline float clamp(float v,float lo,float hi) {return min(max(v,lo),hi);}
inline float smoothstep(float lo,float hi,float x) {float t=clamp((x-lo)/(hi-lo),0.f,1.f);return t*t*(3-2*t);}
inline float2 sin(float2 v) {return {sin(v.x),sin(v.y)};}
template<typename T> inline T mix(T a,T b,float t) {return a+(b-a)*t;}
#define thread
#define constant const
inline float2 make2(float a,float b){return {a,b};}
inline float3 make3(float a){return {a,a,a};}
inline float3 make3(float2 p,float z){return {p.x,p.y,z};}
inline float3 make3(float a,float b,float c){return {a,b,c};}
inline float4 make4(float2 a,float b,float c){return {a.x,a.y,b,c};}
inline float4 make4(float2 a,float2 b){return {a.x,a.y,b.x,b.y};}
inline float4 make4(float3 a,float b){return {a.x,a.y,a.z,b};}
#define float2(...) make2(__VA_ARGS__)
#define float3(...) make3(__VA_ARGS__)
#define float4(...) make4(__VA_ARGS__)
