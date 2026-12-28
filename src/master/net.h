// net.h - a small network that says how a round will end for a player, from what that player can see.
#pragma once
#include "planner.h"
#include <vector>
#include <cstdio>
constexpr int H1 = 64, H2 = 32, OWN = 24 * 16, PAT = 12 * 4, OWNS = 12, TOP = 16, OPP = 48, OTH = 24, UNS = 16, PLS = 5, IN = OWN + PAT + OWNS + TOP + OPP + OTH + UNS + PLS;
typedef float V8 __attribute__((vector_size(32))); 
struct Net { // input -> H1 (clipped) -> H2 -> 2 heads, plus a straight line from the input to each head
    alignas(32) float a[IN][H1], ab[H1], b[H2][H1], bb[H2], c[2][H2], cb[2], l[IN][8];
    void init(uint64_t seed) { Rng r(seed); auto u = [&](float s) { return ((r.next() >> 40) / 16777216.f * 2 - 1) * s; }; for (auto& x : a) for (auto& y : x) y = u(.15f); for (auto& y : ab) y = u(.1f); for (auto& x : b) for (auto& y : x) y = u(.2f); for (auto& y : bb) y = .1f; for (auto& x : c) for (auto& y : x) y = u(.2f); cb[0] = cb[1] = 0; memset(l, 0, sizeof l); }
    bool load(const char* f) { FILE* p = fopen(f, "rb"); if (!p) return false; bool ok = fread(this, sizeof *this, 1, p) == 1; fclose(p); return ok; }
    void save(const char* f) const { FILE* p = fopen(f, "wb"); fwrite(this, sizeof *this, 1, p); fclose(p); }
};
struct Acc { alignas(32) float h[H1]; float o[2]; };
struct Feat { int n = 0; int16_t i[160]; float x[160]; void add(int k, float v = 1) { i[n] = k; x[n++] = v; } };
inline void addTo(const Net& w, Acc& t, int k, float x) { V8* h = (V8*)t.h; const V8* a = (const V8*)w.a[k]; for (int j = 0; j < H1 / 8; j++) h[j] += a[j] * x; t.o[0] += w.l[k][0] * x; t.o[1] += w.l[k][1] * x; }
struct ToFeat { Feat& f; void operator()(int k, float x = 1) { f.add(k, x); } };
struct ToAcc { const Net& w; Acc& t; void operator()(int k, float x = 1) { addTo(w, t, k, x); } };
inline float headOut(const Net& w, const Acc& t, int head) {
    alignas(32) V8 z[H1 / 8]; const V8* h = (const V8*)t.h; const V8 zero = {}, one = zero + 1.f; for (int j = 0; j < H1 / 8; j++) { V8 v = h[j]; v = (V8)(((__v8si)v) & (v > zero)); z[j] = v < one * 4 ? v : one * 4; }
    float y = w.cb[head] + t.o[head];
    for (int k = 0; k < H2; k++) { V8 s = zero; const V8* b = (const V8*)w.b[k]; for (int j = 0; j < H1 / 8; j++) s += b[j] * z[j]; float v = w.bb[k] + s[0] + s[1] + s[2] + s[3] + s[4] + s[5] + s[6] + s[7]; if (v > 0) y += v * w.c[head][k]; }
    return y;
}
// ---- features ----
inline int bucket(int h) { return h < 5 ? h : h < 7 ? 5 : h < 10 ? 6 : h < 15 ? 7 : 8; }
inline uint32_t R1(uint32_t m) { return m >> ROWS; }
struct Pat { int touch, split; uint32_t done; };
inline Pat pattern(uint32_t m, uint32_t filled) { // pairs of one number that a third card could still join, and the slots that would finish one
    uint32_t r = m >> ROWS, l = m << ROWS, d = m >> 1 & ONE_BELOW, u = (m & ONE_BELOW) << 1, t = 0; Pat p;
    uint32_t a = (r & m >> 2 * ROWS) | (l & m << 2 * ROWS) | (d & m >> 2 & TWO_BELOW) | (u & (m & TWO_BELOW) << 2), s = (l & r) | (u & d); (void)t;
    a &= ALL & filled & ~m; s &= ALL & filled & ~m; p.touch = __builtin_popcount(a); p.split = __builtin_popcount(s); p.done = a | s; return p;
}
template <class F> inline void ownFeat(F f, const View& q, int hidden, int points) {
    uint32_t filled = ALL & ~q.showing(EMPTY), hid = q.showing(HIDDEN); int k = 0;
    for (uint32_t m = filled; m; m &= m - 1) { int i = __builtin_ctz(m); f(i * 16 + (q[i] == HIDDEN ? 15 : q[i] + 2)); }
    k = OWN; for (uint32_t m = filled & ~hid; m;) { int v = q[__builtin_ctz(m)]; uint32_t s = q.showing(v); m &= ~s; if (v < 1 || !(s & (s - 1))) continue; Pat p = pattern(s, filled); if (!p.done) continue; int b = k + (v - 1) * 4; if (p.touch) f(b, p.touch); if (p.split) f(b + 1, p.split); if (int n = __builtin_popcount(p.done & hid)) f(b + 2, n); f(b + 3); }
    k = OWN + PAT; f(k + bucket(hidden)); f(k + 9, hidden / 12.f); f(k + 10, points / 25.f); f(k + 11, __builtin_popcount(filled) / 12.f);
}
template <class F> inline void topFeat(F f, int v) { f(OWN + PAT + OWNS + v + 2); }
struct Unseen { float p[VALUES]; int n; Unseen(const Game& g) { int c[VALUES]; n = 0; for (int v = 0; v < VALUES; v++) c[v] = COUNT[v]; for (int k = 0; k < g.pileN; k++) c[g.pile[k] + 2]--; for (int q = 0; q < g.players; q++) for (int i = 0; i < CARDS; i++) if (g.board[q].see[i] < HIDDEN) c[g.board[q].see[i] + 2]--; for (int x : c) n += x; for (int v = 0; v < VALUES; v++) p[v] = n ? c[v] / (float)n : COUNT[v] / 150.f; } };
template <class F> inline void restFeat(F f, const Game& g, int me, const Unseen& u) { // everything but my own board and the discard on top
    int k = OWN + PAT + OWNS + TOP; const Board& nb = g.board[(me + 1) % g.players]; uint32_t filled = ALL & ~nb.see.showing(EMPTY); int high = 0;
    f(k + bucket(nb.hidden)); f(k + 9, nb.hidden / 12.f); f(k + 10, nb.points / 25.f); f(k + 11, (nb.points + 5.07f * nb.hidden) / 40.f);
    for (int v = 1; v <= 12; v++) { uint32_t s = nb.see.showing(v); if (!s) continue; high = v; f(k + 12 + v - 1); if (pattern(s, filled).done) f(k + 24 + v - 1); } f(k + 36, high / 6.f);
    k += OPP; float est[MAX_PLAYERS], low = 1e9, sum = 0; int soon = 99, n = 0; for (int p = 0; p < g.players; p++) if (p != me) { const Board& b = g.board[p]; est[n] = b.points + 5.07f * b.hidden; low = std::min(low, est[n]); sum += est[n++]; soon = std::min(soon, b.hidden); }
    f(k + bucket(soon)); f(k + 9, soon / 12.f); f(k + 10, low / 40.f); f(k + 11, sum / n / 40.f); const Board& before = g.board[(me + g.players - 1) % g.players]; f(k + 12, before.hidden / 12.f); f(k + 13, before.points / 25.f);
    f(k + 14, std::min(low, 60.f) * std::min(low, 60.f) / 1600.f); f(k + 15, soon < 3); f(k + 16, 1.f / (1 + soon));
    k += OTH; for (int v = 0; v < VALUES; v++) f(k + v, (u.p[v] - COUNT[v] / 150.f) * 15); f(k + 15, u.n / 75.f - 1); k += UNS; f(k + std::min(g.players, 5) - 2);
}
constexpr int DRAWING = IN - 1; // set for the second head: about to draw a card
