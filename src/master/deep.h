// deep.h - plays by the network: for every option it averages over the cards that could turn up and keeps the best outcome.
#pragma once
#include "net.h"
class Deep : public Player {
public:
    const Net& w; Planner guide; std::vector<Planner> seat; Rng r; int most, tries; // most: first slots looked at; tries: futures dealt when going out is on the table
    Deep(const Net& n, const Params& p, int most = 4, int tries = 60, uint64_t seed = 5) : w(n), guide(p), seat(MAX_PLAYERS, Planner(p)), r(seed), most(most), tries(tries) {}
    Acc rest; Unseen u{Game0()}; float outU[80]; bool haveOut; float topMix[H1], topMixO[2];
    static const Game& Game0() { static Game g = [] { Game x; memset((void*)&x, 0, sizeof x); x.players = 2; for (int p = 0; p < 2; p++) for (int i = 0; i < SLOTS; i++) x.board[p].see[i] = EMPTY; return x; }(); return g; }
    static void imagine(Game& g, Rng& r) { int8_t* un[DECK]; int n = 0; for (int p = 0; p < g.players; p++) for (int i = 0; i < CARDS; i++) if (g.board[p].see[i] == HIDDEN) un[n++] = &g.board[p].card[i]; for (int p = 0; p < g.players; p++) for (int i = 0; i < g.sn[p]; i++) un[n++] = &g.st[p][i]; while (n > 1) { int k = r.below(n--); std::swap(*un[k], *un[n]); } }
    void start(const Game& g) {
        u = Unseen(g); memcpy(rest.h, w.ab, sizeof w.ab); rest.o[0] = rest.o[1] = 0; restFeat(ToAcc{w, rest}, g, g.turn, u); haveOut = false;
        Acc m; memset(&m, 0, sizeof m); for (int v = 0; v < VALUES; v++) addTo(w, m, OWN + PAT + OWNS + v, u.p[v]); memcpy(topMix, m.h, sizeof m.h); topMixO[0] = m.o[0]; topMixO[1] = m.o[1];
        if (g.mine().hidden <= 2) { // what each total would be worth if this turn ended the round for me
            for (float& x : outU) x = 0;
            for (int k = 0; k < tries; k++) { Game f = g; imagine(f, r); f.ender = f.turn; f.left = f.players; int me = f.turn; f.endTurn(); while (!f.over) playTurn(f, seat[f.turn], r); float sum = 0; int low = 999; for (int p = 0; p < f.players; p++) if (p != me) { sum += f.raw[p]; low = std::min(low, f.raw[p]); } sum /= f.players - 1;
                for (int T = -15; T < 65; T++) outU[T + 15] += sum - (T > 0 && low < T ? 2 * T : T); }
            for (float& x : outU) x /= tries * 10; haveOut = true;
        }
    }
    float out(int T) const { return T < 65 ? outU[std::max(T, -15) + 15] : outU[79] - (T - 64) * .2f; }
    void own(Acc& a, const View& q, int hidden, int points) const { a = rest; ownFeat(ToAcc{w, a}, q, hidden, points); }
    float withTop(const Acc& a, int top, int head = 0) const { Acc t = a; if (top < -2) { V8* h = (V8*)t.h; const V8* m = (const V8*)topMix; for (int j = 0; j < H1 / 8; j++) h[j] += m[j]; t.o[0] += topMixO[0]; t.o[1] += topMixO[1]; } else addTo(w, t, OWN + PAT + OWNS + top + 2, 1); return headOut(w, t, head); }
    static constexpr int ANY = -99;
    static int hid(const View& q) { return __builtin_popcount(q.showing(HIDDEN)); }
    static int pts(const View& q) { int s = 0; for (int i = 0; i < CARDS; i++) if (q[i] < HIDDEN) s += q[i]; return s; }
    float board(const View& q, int hidden, int points, int top) const { if (!hidden) return out(points); Acc a; own(a, q, hidden, points); return withTop(a, top); }
    template <class F> static float leaves(View q, int top, F f) { // removes every set, sliding the better way; f(board, top) judges what is left
        int line = q.findSet(); if (line < 0) return f(q, top); int v = q[LINES.slot[line][0]]; View o = q; removeAndSlide(q, line, false); removeAndSlide(o, line, true); float x = leaves(q, v, f); return memcmp(&q, &o, sizeof q) ? std::max(x, leaves(o, v, f)) : x;
    }
    static uint32_t completing(uint32_t m) { return pattern(m, ALL).done; }
    // the best use of card x with board q in front of me (no sets on it). set: the number of a set removed this turn, or ANY. Fills `at` with the slot, -1 to discard
    float after(const View& q, int hidden, int points, int x, int set, int& at) const {
        at = -1; Acc a; own(a, q, hidden, points); float best = hidden ? withTop(a, set == ANY ? x : set) : out(points);
        uint32_t filled = ALL & ~q.showing(EMPTY), H = q.showing(HIDDEN), sx = q.showing(x), c = completing(sx) & filled; uint32_t mask[VALUES] = {}, done[VALUES] = {}; for (uint32_t m = filled & ~H; m;) { int v = q[__builtin_ctz(m)]; uint32_t s = q.showing(v); m &= ~s; mask[v + 2] = s; if (v > 0 && (s & (s - 1))) done[v + 2] = pattern(s, filled).done; }
        auto pat = [&](Acc& t, int v, uint32_t s, uint32_t h, float sign) { if (v < 1 || !(s & (s - 1))) return; Pat p = pattern(s, filled); if (!p.done) return; int b = OWN + (v - 1) * 4; if (p.touch) addTo(w, t, b, sign * p.touch); if (p.split) addTo(w, t, b + 1, sign * p.split); if (int n = __builtin_popcount(p.done & h)) addTo(w, t, b + 2, sign * n); addTo(w, t, b + 3, sign); };
        for (uint32_t m = filled & ~sx; m; m &= m - 1) {
            int j = __builtin_ctz(m), o = q[j]; float e; bool wasHidden = o == HIDDEN; int nh = hidden - wasHidden, np = points + x - (wasHidden ? 0 : o), top = set != ANY ? set : wasHidden ? ANY : o;
            if (c >> j & 1) { View n = q; n[j] = x; e = leaves(n, top, [&](const View& z, int t) { return board(z, hid(z), pts(z), t); }); }
            else if (!nh) e = out(np);
            else {
                Acc t = a; addTo(w, t, j * 16 + (wasHidden ? 15 : o + 2), -1); addTo(w, t, j * 16 + x + 2, 1); int k = OWN + PAT; addTo(w, t, k + 10, (np - points) / 25.f); uint32_t h2 = H & ~(1u << j);
                pat(t, x, sx, H, -1); pat(t, x, sx | 1u << j, h2, 1);
                if (wasHidden) { if (bucket(nh) != bucket(hidden)) { addTo(w, t, k + bucket(hidden), -1); addTo(w, t, k + bucket(nh), 1); } addTo(w, t, k + 9, -1 / 12.f); for (int v = 1; v <= 12; v++) if (v != x && done[v + 2] >> j & 1) addTo(w, t, OWN + (v - 1) * 4 + 2, -1); }
                else { pat(t, o, mask[o + 2], H, -1); pat(t, o, mask[o + 2] & ~(1u << j), H, 1); }
                e = withTop(t, top);
            }
            if (e > best) { best = e; at = j; }
        }
        return best;
    }
    float first(const Game& g, int i, int v) const { // putting v on slot i, then the best use of whatever comes out
        const Board& b = g.mine(); View q = b.see; int out = q[i]; q[i] = v; bool sets = q.findSet() >= 0; int at;
        auto then = [&](int x) { if (!sets) return after(q, b.hidden - (out == HIDDEN), b.points + v - (out == HIDDEN ? 0 : out), x, ANY, at); return leaves(q, ANY, [&](const View& z, int t) { return after(z, hid(z), pts(z), x, t, at); }); };
        if (out != HIDDEN) return then(out);
        float e = 0; for (int x = 0; x < VALUES; x++) if (u.p[x] > 0) e += u.p[x] * then(x - 2); return e;
    }
    float bestFirst(const Game& g, int v, int& at) {
        int s[CARDS + 1], n = guide.options(g, v, s, most); at = -1; if (g.mine().hidden == 1) { int i = __builtin_ctz(g.mine().see.showing(HIDDEN)); if (std::find(s, s + n, i) == s + n) s[n++] = i; }
        float best = -1e9; for (int k = 0; k < n; k++) { float e = first(g, s[k], v); if (e > best) { best = e; at = s[k]; } } return best;
    }
    float drawing(const Game& g) const { const Board& b = g.mine(); Acc a; own(a, b.see, b.hidden, b.points); addTo(w, a, DRAWING, 1); return withTop(a, g.top(), 1); }
    int take(const Game& g) override { if (g.ender >= 0) return guide.take(g); start(g); int at; float e = bestFirst(g, g.top(), at); return at >= 0 && e > drawing(g) ? at : -1; }
    int place(const Game& g, int v) override { if (g.ender >= 0) return guide.place(g, v); int at; float e = bestFirst(g, v, at); const Board& b = g.mine(); return at >= 0 && e > board(b.see, b.hidden, b.points, v) ? at : -1; }
    int second(const Game& g, int v, int from) override { if (g.ender >= 0) return guide.second(g, v, from); const Board& b = g.mine(); int at; after(b.see, b.hidden, b.points, v, from < 0 ? g.top() : ANY, at); return at; }
    bool downFirst(const Game& g, const View& a, const View& b) override { if (g.ender >= 0) return guide.downFirst(g, a, b); auto f = [&](const View& z) { return leaves(z, ANY, [&](const View& y, int t) { return board(y, hid(y), pts(y), t); }); }; return f(b) > f(a); }
};
