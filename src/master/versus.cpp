#define main other
#include "train.cpp"
#undef main
// one stand-in for a person against a table of bots, old and new
int main(int ac,char**av){static Net w;w.load(av[1]);League l=loadLeague("strategies.txt");Params b=find(l,"Table rules").p;int games=atoi(av[2]),n=atoi(av[3]);
struct P{string n;Params p;double noise;};vector<P> who;auto add=[&](string s,double a,double c,double z){Params p=b;p.out_points=a;p.out_lead=c;who.push_back({s,p,z});};add("good rules, normal",20,5,0);add("good rules, goes out early",30,2,0);add("slips a bit, goes out early",30,2,1.5);
for(auto&x:who)for(int deep:{0,1}){atomic<int> next{0};double win[2]={};auto run=[&](int id){Planner hero(x.p,x.noise);vector<Planner> o(5,Planner(b));vector<Deep> d;for(int k=0;k<5;k++)d.emplace_back(w,b,6,50,id*10+k);for(int i;(i=next++)<games;){int m=i%n,start=i/n%n,tot[5]={},high=0;Rng r(900000+i);Game g;Player*at[5];for(int p=0;p<n;p++)at[p]=p==m?(Player*)&hero:deep?(Player*)&d[p]:(Player*)&o[p];while(high<100){g.deal(n,start,r);playRound(g,at,r);if(g.ender>=0)start=g.ender;for(int p=0;p<n;p++)high=max(high,tot[p]+=g.score[p]);}int lo=*min_element(tot,tot+n);if(tot[m]==lo)win[id]+=1./count(tot,tot+n,lo);}};thread t(run,1);run(0);t.join();double q=(win[0]+win[1])/games;printf("%-28s vs %d %-7s wins %.1f%% +-%.1f\n",x.n.c_str(),n-1,deep?"Masters":"Experts",100*q,196*sqrt(q*(1-q)/games));fflush(stdout);}}
