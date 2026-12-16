// Search is CPU-only, once per generation. Clang builds this source twice:
// for the Apple TV app and as a freestanding WebAssembly module for the web.
#pragma once
#include "FlameMath.h"

namespace discovery {
struct Rule {
    float4 gene[3], graph;
};
struct Shape {
    float4 sectors, extent;
};
struct Trial {
    float4 motion, space, view, model;
    Rule parent, donor;
    Shape recent[3];
    Rule winner;
    Shape result;
};
static_assert(sizeof(Trial) == 96*sizeof(float), "Check JS and Swift workspaces");

struct Random {
    uint state;
    float roll() { return min(.999999f, nextRandom(state)); }
    int index(int n) {return int(roll()*float(n));}
    float signedUnit() { return 2.f*roll()-1.f; }
    float4 gene() {
        return make4(make2(float(1+index(12)),3.14f*signedUnit()),
                     .48f+.52f*roll(),signedUnit());
    }
};

inline Rule mutate(Random &rng, const Rule &parent, const Rule &donor, float amount, int attempt) {
    Rule child;
    // Keep one inherited map and replace a different one. The remaining
    // slot can cross over with a saved scene or an older generation.
    int keep=rng.index(3);
    int replace=(keep+1+rng.index(2))%3;
    for(int i=0;i<3;i++){
        if(i==keep && parent.graph.x>0.f) child.gene[i]=parent.gene[i];
        else if(i==replace) child.gene[i]=rng.gene();
        else if(donor.graph.x>0.f && (attempt%2==0 || rng.roll()<.6f))
            child.gene[i]=donor.gene[rng.index(3)];
        else if(parent.graph.x>0.f && rng.roll()<.55f) {
            float4 g=parent.gene[i];
            g.y=clamp(g.y+.56f*rng.signedUnit(),-3.14f,3.14f);
            g.w=clamp(g.w+.38f*rng.signedUnit(),-1.f,1.f);
            child.gene[i]=g;
        } else child.gene[i]=rng.gene();
    }
    if(rng.roll()<.55f) {
        int j=(keep+1+rng.index(2))%3;
        float4 g=child.gene[j]; child.gene[j]=child.gene[keep]; child.gene[keep]=g;
    }
    float route=attempt==0 && parent.graph.x>0.f ? parent.graph.y : float(rng.index(6));
    child.graph=make4(make2(amount*(.84f+.16f*rng.roll()),route),
                      rng.signedUnit(),3.14f*rng.signedUnit());
    return child;
}

inline float distance4(float4 a,float4 b) {
    float4 d=a-b;
    return abs(d.x)+abs(d.y)+abs(d.z)+abs(d.w);
}

// Probe the actual trajectory at two moments, with identical random addresses
// for every contender. Use a small occupancy grid, never a GPU readback.
inline float measure(Lane lane, const Rule &rule, const Trial &trial, Shape &shape){
    lane.opA=rule.gene[0]; lane.opB=rule.gene[1]; lane.opC=rule.gene[2]; lane.graph=rule.graph;
    float score=0.f;
    const int n=80;
    for(int time=0;time<2;time++){
        unsigned char bins[96]={};
        float4 sectors={};
        float x=0,y=0,xx=0,yy=0,xy=0;
        int hits=0, occupied=0, hot=0;
        for(int i=0;i<n;i++){
            float2 axis;
            float4 p=orbit(lane, uint(i)*0x9e3779b9u+uint(time)*0xb5297a4du,axis);
            if(!(abs(p.x)<1.7777f && abs(p.y)<1.f))continue;
            float u=p.x*.5625f, v=p.y;
            x+=u; y+=v; xx+=u*u; yy+=v*v; xy+=u*v;
            hits++;
            sectors[(u>0.f?1:0)+(v>0.f?2:0)]+=1.f;
            int ix=int((u+1.f)*6.f), iy=int((v+1.f)*4.f);
            int slot=iy*12+ix;
            if(slot>=0 && slot<96){
                int count=++bins[slot];
                if(count==1)occupied++;
                if(count>hot)hot=count;
            }
        }
        float k=1.f/max(1.f,float(hits));
        x*=k; y*=k;
        float sx=sqrt(max(0.f,xx*k-x*x)),sy=sqrt(max(0.f,yy*k-y*y));
        float spread=sx+sy;
        float fill=float(occupied)/n;
        // Avoid small bright knots, blank corners and uniform visual noise.
        score-=.54f*abs(fill-.435f)+.33f*abs(spread-.76f)
               +1.7f*max(0.f,.67f-float(hits)/n)+1.4f*max(0.f,float(hot)*k-.15f)
               +.7f*max(0.f,abs(x)+abs(y)-.46f);
        if(time==0) shape={sectors*k,make4(make2(sx,sy),(xy*k-x*y)*2.f,fill)};
        lane.motion.x+=2.73f;
    }
    float nearest=1.2f;
    for(const Shape &other:trial.recent) {
        if(other.extent.w>0.f)
            nearest=min(nearest,distance4(shape.sectors,other.sectors)+distance4(shape.extent,other.extent));
    }
    return score+.39f*nearest;
}

inline void search(uint seed,float amount,Trial &trial) {
    Random rng={seed};
    Lane lane={trial.motion,trial.space,trial.view,trial.model,{},{},{},{}};
    float best=-1e5f;
    for(int i=0;i<7;i++){
        Rule candidate=mutate(rng,trial.parent,trial.donor,amount,i);
        Shape seen;
        float fitness=measure(lane,candidate,trial,seen);
        if(fitness>best){
            trial.winner=candidate;
            trial.result=seen;
            best=fitness;
        }
    }
}
}

#ifdef __wasm__
static discovery::Trial scratch;
extern "C" unsigned workspace(){ return reinterpret_cast<unsigned>(&scratch); }
extern "C" void evolve(unsigned seed,float amount){ discovery::search(seed,amount,scratch); }
#endif
