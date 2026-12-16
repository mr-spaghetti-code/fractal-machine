// The Simulator on a virtualized Mac can have no Metal device. In that case
// rasterize the same orbits and color pipeline into a small CPU light field.
#include <vector>
#include <cstring>
#include "Bridge.h"
#include "Color.h"
#include "Discovery.h"

void fmChoose(unsigned int seed, float amount, float *workspace) {
    discovery::Trial trial;
    std::memcpy(&trial, workspace, sizeof(trial));
    discovery::search(seed, amount, trial);
    std::memcpy(workspace, &trial, sizeof(trial));
}

static_assert(sizeof(Frame)==384, "Frame must match Swift");
namespace {
struct Level {
    int w, h;
    std::vector<float2> data;
    Level(int w, int h): w(w), h(h), data(w*h) {}
    float2 at(int x,int y) const {
        return data[std::clamp(y,0,h-1)*w+std::clamp(x,0,w-1)];
    }
    float2 diffuse(float2 uv) const {
        float2 size=make2(w,h), scaled=uv*size-.5f;
        float2 j=make2(floor(scaled.x),floor(scaled.y)), s=scaled-j, r=1.f-s;
        float2 a=r*r*r/6.f, d=s*s*s/6.f, k=a+(4.f-6.f*s*s+3.f*s*s*s)/6.f;
        float2 lo=(j+.5f-a/k)/size, hi=(j+1.5f+d/(1.f-k))/size;
        return mix(mix(read(hi),read(make2(lo.x,hi.y)),k.x),
                   mix(read(make2(hi.x,lo.y)),read(lo),k.x),k.y);
    }
    float2 read(float2 uv) const {
        float x=uv.x*w-.5f, y=uv.y*h-.5f;
        int i=int(floor(x)), j=int(floor(y));
        return mix(mix(at(i,j),at(i+1,j),x-i),mix(at(i,j+1),at(i+1,j+1),x-i),y-j);
    }
};
struct Film {
    std::vector<Level> mip;
    Film(int w, int h) {
        for (int i=0; i<6; ++i) mip.emplace_back(max(1,w>>i),max(1,h>>i));
    }
    float3 color(float2 uv, const Frame& f) const {
        float2 v=mip[0].read(uv), n=mip[1].read(uv);
        float2 l=mix(mip[2].read(uv),mip[3].read(uv),.4f);
        float2 d=mix(.07f*v+.33f*n+.60f*l,.42f*v+.35f*n+.23f*l,f.light.y);
        float fibers = filamentWeight(f);
        if (fibers > 0.f) d=mix(d,filterRibbon(mip[0].diffuse(uv),mip[1].diffuse(uv),l),fibers);
        return develop(d,mip[4].diffuse(uv),mip[5].diffuse(uv),f);
    }
    void draw(const Frame& f, unsigned char* dst, int count) {
        Level &base=mip.front();
        int w=base.w,h=base.h;
        for (auto &v:base.data) v*=f.light.x;
        for (int i=0;i<count;++i) {
            auto p=trajectory(i,f).point;
            float x=w*.5f+h*.5f*p.x, y=h*.5f*(1.f-p.y);
            if (!(x>=0 && y>=0 && x<w && y<h)) continue;
            float weight=exp(.56f*clamp(p.z,-1.6f,1.6f));
            base.data[int(y)*w+int(x)]+=make2(weight,weight*p.w);
        }
        for (int i=1; i<6; ++i) {
            auto &s=mip[i-1], &d=mip[i];
            for (int y=0;y<d.h;++y) for(int x=0;x<d.w;++x)
                d.data[y*d.w+x]=.25f*(s.at(2*x,2*y)+s.at(2*x+1,2*y)+s.at(2*x,2*y+1)+s.at(2*x+1,2*y+1));
        }
        for(int y=0; y<h; ++y) for(int x=0; x<w; ++x){
            float2 uv=make2((x+.5f)/w,(y+.5f)/h);
            float3 c=color(folded(uv,f.a.model.z,f.canvas.x),f);
            if (f.a.model.z!=f.b.model.z && f.canvas.w>0.f)
                c=mix(c,color(folded(uv,f.b.model.z,f.canvas.x),f),f.canvas.w);
            for(int k=0;k<3;++k) *dst++=(unsigned char)clamp(255.f*c[k]+(k==2?3.f:1.f),0.f,255.f);
            *dst++=255;
        }
    }
};
}
void *makeFilm(int width,int height) {return new Film(width,height);}
void freeFilm(void *storage) {delete static_cast<Film*>(storage);}
void drawFilm(void *storage,const void *frame,unsigned char *pixels,int samples) {
    Frame f;
    std::memcpy(&f,frame,sizeof(f));
    static_cast<Film*>(storage)->draw(f,pixels,samples);
}
