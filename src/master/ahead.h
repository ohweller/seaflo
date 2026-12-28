// ahead.h - the network's best few options, each played out many times on the same imagined futures.
#pragma once
#include "deep.h"
struct Ahead : Deep {
    int futures, cycles, keep; float trust; std::vector<Deep> inner; bool deepSeats; // cycles: rounds of the table before the network judges the rest (99: to the end); trust: weight of the network's own opinion, in futures
    Ahead(const Net& n, const Params& p, int most, int tries, int futures, int cycles, int keep, float trust, bool deepSeats, uint64_t seed) : Deep(n, p, most, tries, seed), futures(futures), cycles(cycles), keep(keep), trust(trust), deepSeats(deepSeats), bp(p) { if (deepSeats) for (int k = 0; k < MAX_PLAYERS; k++) inner.emplace_back(n, p, 3, 20, seed + 50 + k); }
    struct J : Deep { using Deep::Deep; float lastValue = 0; int turnOf(const Game& g) { start(g); int at; float e = bestFirst(g, g.top(), at); lastValue = std::max(e, drawing(g)); return 0; } };
    J* jd = nullptr; ~Ahead() { delete jd; } Ahead(const Ahead&) = delete;
    J& judge() { if (!jd) jd = new J(w, find0(), 3, 20, 99); return *jd; }
    Params bp; const Params& find0() const { return bp; }
    Player& who(int p) { return deepSeats ? (Player&)inner[p] : (Player&)seat[p]; }
    float rest1(Game& f, int me) { // play on, then judge
        for (int k = 0; !f.over && k < cycles * f.players; k++) { if (k % f.players == f.players - 1 && k > (cycles - 1) * f.players && cycles < 90) break; playTurn(f, who(f.turn), r); }
        if (f.over) { float s = 0; for (int p = 0; p < f.players; p++) if (p != me) s += f.score[p]; return (s / (f.players - 1) - f.score[me]) / 10; }
        if (f.ender >= 0) { while (!f.over) playTurn(f, seat[f.turn], r); float s = 0; for (int p = 0; p < f.players; p++) if (p != me) s += f.score[p]; return (s / (f.players - 1) - f.score[me]) / 10; }
        // the start of my own turn: what the network expects if I take the better of drawing and the discard
        J& d = judge(); int t = d.turnOf(f); (void)t; return d.lastValue;
    }
    struct Opt { int slot; float net, sum; };
    int pick(const Game& g, std::vector<Opt>& o, int kind, int card, int from) { // kind 0: slot for the top discard or DRAW; 1: the drawn card; 2: the card that came out
        std::sort(o.begin(), o.end(), [](auto& a, auto& b) { return a.net > b.net; }); if ((int)o.size() > keep) o.resize(keep); if (o.size() < 2) return o[0].slot;
        int me = g.turn; uint64_t s0 = r.next(); for (auto& x : o) x.sum = 0;
        for (int k = 0; k < futures; k++) { Game base = g; r = Rng(s0 + k); imagine(base, r); uint64_t s1 = r.next(); for (auto& x : o) { Game f = base; r = Rng(s1); J& me2 = judge(); 
                if (kind == 0) { if (x.slot == -50) { int c = f.draw(r); me2.start(f); finishTurn(f, me2, c, me2.place(f, c)); } else { int c = f.pile[--f.pileN]; me2.start(f); finishTurn(f, me2, c, x.slot); } }
                else if (kind == 1) { me2.start(f); finishTurn(f, me2, card, x.slot); }
                else { me2.start(f); bool cleared = from < 0; int c = card, i = x.slot; if (i >= 0) { c = f.replace(i, c); if (f.removeSets(me, &me2, NoLog())) cleared = true; } f.pile[f.pileN++] = c; if (cleared) for (int q = 0, n = f.pileN - 1; q < SET; q++, n--) std::swap(f.pile[n], f.pile[n - 1]); f.endTurn(); }
                x.sum += rest1(f, me); } }
        int b = 0; for (size_t k = 1; k < o.size(); k++) if ((o[k].sum + trust * o[k].net) > (o[b].sum + trust * o[b].net)) b = k; return o[b].slot;
    }
    void options(const Game& g, int v, std::vector<Opt>& o) { int s[CARDS + 1], n = guide.options(g, v, s, most); if (g.mine().hidden == 1) { int i = __builtin_ctz(g.mine().see.showing(HIDDEN)); if (std::find(s, s + n, i) == s + n) s[n++] = i; } for (int k = 0; k < n; k++) o.push_back({s[k], first(g, s[k], v), 0}); }
    int take(const Game& g) override { if (g.ender >= 0) return guide.take(g); start(g); std::vector<Opt> o; options(g, g.top(), o); std::sort(o.begin(), o.end(), [](auto& a, auto& b) { return a.net > b.net; }); if (o.size() > 2) o.resize(2); o.push_back({-50, drawing(g), 0}); int x = pick(g, o, 0, g.top(), 0); return x == -50 ? -1 : x; }
    int place(const Game& g, int v) override { if (g.ender >= 0) return guide.place(g, v); start(g); std::vector<Opt> o; options(g, v, o); const Board& b = g.mine(); o.push_back({-1, board(b.see, b.hidden, b.points, v), 0}); return pick(g, o, 1, v, 0); }
    int second(const Game& g, int v, int from) override {
        if (g.ender >= 0) return guide.second(g, v, from); start(g); const Board& b = g.mine(); std::vector<Opt> o; int set = from < 0 ? g.top() : ANY; o.push_back({-1, board(b.see, b.hidden, b.points, set == ANY ? v : set), 0});
        for (int j = 0; j < CARDS; j++) if (b.see[j] != EMPTY && b.see[j] != v) { View n = b.see; int x = n[j]; n[j] = v; o.push_back({j, leaves(n, set != ANY ? set : x == HIDDEN ? ANY : x, [&](const View& z, int t) { return board(z, hid(z), pts(z), t); }), 0}); } return pick(g, o, 2, v, from); }
};
