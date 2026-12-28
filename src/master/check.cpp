#include "deep.h"
#include "league.h"
struct D2:Deep{using Deep::Deep; // brute force version of after()
 float slow(const View&q,int hidden,int points,int x,int set,int&at){at=-1;float b=board(q,hidden,points,set==ANY?x:set);for(int j=0;j<CARDS;j++)if(q[j]!=EMPTY&&q[j]!=x){View n=q;int o=n[j];n[j]=x;int top=set!=ANY?set:o==HIDDEN?ANY:o;float e=leaves(n,top,[&](const View&z,int t){return board(z,hid(z),pts(z),t);});if(e>b){b=e;at=j;}}return b;}};
int main(int c,char**v){League l=loadLeague("strategies.txt");Params base=find(l,"Table rules").p;static Net w;w.load(v[1]);D2 d(w,base,4,60);Planner p(base);Rng r(3);double worst=0;long n=0,agree=0,turns=0;double sd=0,sm=0,cal[10]={},cn[10]={};
 std::vector<std::pair<float,int>> pend[5];
 for(int k=0;k<300;k++){Game g;g.deal(3,0,r);for(auto&x:pend)x.clear();while(!g.over){if(g.ender<0){d.start(g);const Board&b=g.mine();if(k<60)for(int x=-2;x<=12;x+=3){int a1,a2;float f=d.after(b.see,b.hidden,b.points,x,Deep::ANY,a1),s=d.slow(b.see,b.hidden,b.points,x,Deep::ANY,a2);worst=std::max(worst,(double)std::abs(f-s));n++;}
   int t1=d.take(g),t2=p.take(g);turns++;agree+=(t1>=0)==(t2>=0);pend[g.turn].push_back({d.drawing(g),g.turns/3});}
  playTurn(g,p,r);}
  for(int q=0;q<3;q++){float o=0;for(int s=0;s<3;s++)if(s!=q)o+=g.score[s]/2.f;float y=(o-g.score[q])/10;for(auto&a:pend[q]){int b=std::min(9,a.second/2);cal[b]+=(a.first-y)*(a.first-y);cn[b]++;sm+=y;sd+=y*y;}}}
 printf("fast vs slow: worst gap %.5f over %ld; take/draw agrees %.0f%%\n",worst,n,100.*agree/turns);printf("outcome variance %.3f; error by turn:",sd/(cn[0]+cn[1]+cn[2]+cn[3]+cn[4]+cn[5]+cn[6]+cn[7]+cn[8]+cn[9]));for(int b=0;b<10;b++)printf(" %.2f(%.0f)",cal[b]/cn[b],cn[b]);puts("");
 // one example: what it does with each card
 Game g;Rng q(8);g.deal(3,0,q);for(int k=0;k<12;k++)playTurn(g,p,q);d.start(g);const Board&b=g.mine();for(int row=0;row<4;row++){for(int c=0;c<6;c++)printf("%4s",b.see[at(row,c)]==HIDDEN?"?":b.see[at(row,c)]==EMPTY?".":std::to_string(b.see[at(row,c)]).c_str());puts("");}
 for(int x=-2;x<=12;x++){int a,o[24];float e=d.bestFirst(g,x,a);p.options(g,x,o,1);printf("card %d: net slot %d (%.2f), rules slot %d (%.2f), pass %.2f\n",x,a,e,o[0],d.first(g,o[0],x),d.board(b.see,b.hidden,b.points,x));}printf("draw %.2f top %d\n",d.drawing(g),g.top());
}
