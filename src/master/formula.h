// formula.h - the learnable version: one 'is it worth it?' sum for every choice, no card counting.
#pragma once
#include "simple.h"
// One formula for every placement: what the spot is worth, minus the card, plus/minus pairs.
// Hidden cards are worth 20 early / 13 later for the first swap, 13 / 5 for the second (more than 6 hidden = early).
// A touching pair is worth 2/3 of its number, a split pair half of that. Both swaps are added up before moving.
struct OneRules { double early=15, late=7; int sw=6; double pr=.667; double takeGain=5; int takeLow=1; bool takeMatch=true; double first=6; double blind=2; int outAt=20,outLead=5; bool dump=true; bool neighbor=true; double minGain=0; bool half=false; int peek=0; double brk=1; bool multi=true; bool two=true; double cap=20; int sw2=6; int lastTake=2; double endWorth=-1; double noise=0; double split=.5; bool goOut=true; };
struct One : Player { OneRules r; mutable Rng dice{77}; double err()const{return r.noise>0?r.noise*(dice.below(2001)/1000.-1)*1.732:0;} One(const OneRules&x={}):r(x){}
 static bool room(const View&s,const Near::Pair&e){return(e.need1>=0&&s[e.need1]!=EMPTY)||(e.need2>=0&&s[e.need2]!=EMPTY);}
 static bool makesSet(const View&s,int i,int v){for(int k=0;k<LINES.count[i];k++){bool a=true;for(int q:LINES.slot[LINES.through[i][k]])a&=q==i||s[q]==v;if(a)return true;}return false;}
 static int partners(const View&s,int i,int v){if(v<=0||v>=HIDDEN)return 0;int c=0;for(int k=0;k<NEAR.n[i];k++)if(s[NEAR.p[i][k].other]==v&&room(s,NEAR.p[i][k]))c++;return c;}
 double part(const View&s,int i,int v)const{if(v<=0||v>=HIDDEN)return 0;double c=0;for(int k=0;k<NEAR.n[i];k++)if(s[NEAR.p[i][k].other]==v&&room(s,NEAR.p[i][k]))c+=NEAR.p[i][k].touching?1:r.split;return r.multi?c:c>0?std::min(1.,c):0;}
 static bool feeds(const Game&g,int v){const View&n=g.board[(g.turn+1)%g.players].see;if(v<=0)return false;for(int i=0;i<CARDS;i++)if(n[i]!=EMPTY&&makesSet(n,i,v))return true;return false;}
 bool last(const Game&g)const{return g.ender>=0;}
 bool out(const Game&g,double mine)const{double rv=1e9;for(int p=0;p<g.players;p++)if(p!=g.turn){int hi=0;for(int8_t v:g.board[p].see.v)if(v<HIDDEN)hi=std::max(hi,(int)v);rv=std::min(rv,g.board[p].points+5.*g.board[p].hidden-(r.dump?hi:0));}return mine<=r.outAt&&(mine<=0||mine<rv-r.outLead);}
 double worth(const Game&g,int c,int hid,bool sec=false)const{return c==HIDDEN?(last(g)?5:hid>(sec?r.sw2:r.sw)?r.early:hid==1&&r.endWorth>=0?r.endWorth:r.late):c;}
 double P(double v)const{return v*r.pr;}
 double gainOn(const Game&g,const View&s,int i,int v,int hid,double pts,bool sec=false)const{bool set=makesSet(s,i,v);if(s[i]==HIDDEN&&hid==1&&!last(g)&&!out(g,pts+(set?-2*v:v)))return -99;
  double w=worth(g,s[i],hid,sec);if(set)return w+2*v;double x=w-v;if(!last(g)){x+=P(v)*part(s,i,v);x-=P(s[i])*r.brk*part(s,i,s[i]);}return x;}
 double gain(const Game&g,int i,int v)const{return gainOn(g,g.mine().see,i,v,g.mine().hidden,g.mine().points);}
 int bestOn(const Game&g,const View&s,int v,int skip,bool second,int hid,double pts,double&G)const{int at=-1;G=-99;for(int i=0;i<CARDS;i++)if(i!=skip&&s[i]!=EMPTY){double x=gainOn(g,s,i,v,hid,pts,second);if(s[i]==HIDDEN)x+=second?(last(g)?0:-r.blind):r.first;if(x>G+1e-9||(x>G-1e-9&&s[i]==HIDDEN)){G=x;at=i;}}return at;}
 int best(const Game&g,int v,int skip,bool second,double&G)const{const Board&b=g.mine();
  if(second||!r.two)return bestOn(g,b.see,v,skip,second,b.hidden,b.points,G);
  int at=-1;G=-99;for(int i=0;i<CARDS;i++)if(b.see[i]!=EMPTY&&b.see[i]!=v){double x=gainOn(g,b.see,i,v,b.hidden,b.points);if(x<-50)continue;if(b.see[i]==HIDDEN){double y=worth(g,HIDDEN,b.hidden)-r.cap;if(b.hidden==1&&!last(g)&&!out(g,b.points+5))y=-99;x=std::max(x,y)+r.first;}else{View w=b.see;int o=w[i];w[i]=v;double pts=b.points-o+v;if(makesSet(b.see,i,v)){int8_t f[CARDS];int k=w.findSet();if(k>=0)removeAndSlide(w,k,false,f);pts-=3*v;}double q;bestOn(g,w,o,makesSet(b.see,i,v)?-1:i,true,b.hidden,pts,q);if(q>0)x+=q;}x+=err();if(x>G+1e-9||(x>G-1e-9&&b.see[i]==HIDDEN)){G=x;at=i;}}return at;}
 int take(const Game&g)override{int v=g.top();const View&s=g.mine().see;double G;int a=best(g,v,-1,false,G);if(a<0)return -1;if(last(g))return v<=r.lastTake||(v>0&&makesSet(s,a,v))?(G>0?a:-1):-1;bool m=false;for(int i=0;i<CARDS&&!m;i++)m=s[i]!=EMPTY&&(partners(s,i,v)||(v>0&&makesSet(s,i,v)));if(v>r.takeLow&&!m)return -1;return G>=r.takeGain?a:-1;}
 int place(const Game&g,int v)override{double G;int a=best(g,v,-1,false,G);if(last(g)&&!r.two){const View&s=g.mine().see;if(a>=0&&v>0&&makesSet(s,a,v))return a;for(int i=0;i<CARDS;i++)if(s[i]==HIDDEN)return i;return G>0?a:-1;}
  if(r.peek&&G<=r.minGain&&g.mine().hidden>r.peek){for(int i=CARDS-1;i>=0;i--)if(g.mine().see[i]==HIDDEN)return i;}
  return G>r.minGain?a:-1;}
 int second(const Game&g,int v,int f)override{const View&s=g.mine().see;double G;int a=best(g,v,f,true,G);double B=-99;if(f>=0)B=gain(g,f,v);double keep=(r.neighbor&&!last(g)&&feeds(g,v))?-4:0;if(B>keep&&B>=G)return f;if(G>keep)return a;(void)s;return -1;}
 double total(const Game&g,const View&w)const{double t=0;for(int i=0;i<CARDS;i++)if(partners(w,i,w[i]))t+=w[i];return t;}
 bool downFirst(const Game&g,const View&a,const View&b)override{return total(g,b)>total(g,a);} };
