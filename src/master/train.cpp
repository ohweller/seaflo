#include "deep.h"
#include "ahead.h"
#include "league.h"
#include <chrono>
using namespace std; static double now() { return chrono::duration<double>(chrono::steady_clock::now().time_since_epoch()).count(); }
struct Sample { Feat f; float y; int8_t head; };
static void state(Sample& s, const Game& g, int me, int head, int top) { const Board& b = g.board[me]; s.head = head; ToFeat f{s.f}; Unseen u(g); restFeat(f, g, me, u); ownFeat(f, b.see, b.hidden, b.points); topFeat(f, top); if (head) f(DRAWING); }
static float value(const Net& w, const Sample& s) { Acc a; memcpy(a.h, w.ab, sizeof w.ab); a.o[0] = a.o[1] = 0; for (int k = 0; k < s.f.n; k++) addTo(w, a, s.f.i[k], s.f.x[k]); return headOut(w, a, s.head); }
struct Adam { Net m, v; double t = 0; Adam() { memset((void*)&m, 0, sizeof m); memset((void*)&v, 0, sizeof v); }
    void step(Net& w, Net& g, float lr) { t++; const int n = sizeof(Net) / 4; float *W = (float*)&w, *G = (float*)&g, *M = (float*)&m, *V = (float*)&v; float c = lr * sqrt(1 - pow(.999, t)) / (1 - pow(.9, t)); for (int i = 0; i < n; i++) { M[i] += .1f * (G[i] - M[i]); V[i] += .001f * (G[i] * G[i] - V[i]); W[i] -= c * M[i] / (sqrtf(V[i]) + 1e-6f); } memset((void*)&g, 0, sizeof g); } };
static double back(const Net& w, Net& g, const Sample& s, float scale) { // one sample's gradient
    Acc a; memcpy(a.h, w.ab, sizeof w.ab); a.o[0] = a.o[1] = 0; for (int k = 0; k < s.f.n; k++) addTo(w, a, s.f.i[k], s.f.x[k]);
    alignas(32) float z[H1], dz[H1] = {}; for (int j = 0; j < H1; j++) z[j] = min(4.f, max(0.f, a.h[j])); float h[H2], y = w.cb[s.head] + a.o[s.head]; for (int k = 0; k < H2; k++) { float v = w.bb[k]; for (int j = 0; j < H1; j++) v += w.b[k][j] * z[j]; h[k] = v; if (v > 0) y += v * w.c[s.head][k]; }
    float e = y - s.y, d = scale * max(-4.f, min(4.f, e)); g.cb[s.head] += d;
    for (int k = 0; k < H2; k++) if (h[k] > 0) { g.c[s.head][k] += d * h[k]; float q = d * w.c[s.head][k]; g.bb[k] += q; for (int j = 0; j < H1; j++) { g.b[k][j] += q * z[j]; dz[j] += q * w.b[k][j]; } }
    for (int j = 0; j < H1; j++) { if (a.h[j] <= 0 || a.h[j] >= 4) dz[j] = 0; g.ab[j] += dz[j]; }
    for (int k = 0; k < s.f.n; k++) { float* p = g.a[s.f.i[k]]; float x = s.f.x[k]; for (int j = 0; j < H1; j++) p[j] += dz[j] * x; g.l[s.f.i[k]][s.head] += d * x; }
    return e * e;
}
static double fit(Net& w, Adam& o, vector<Sample>& d, int batch, float lr, Rng& r) {
    static Net g[2]; static bool z = false; if (!z) { memset((void*)g, 0, sizeof g); z = true; } for (size_t i = d.size(); i > 1; i--) { size_t j = r.below(i); if (j != i - 1) swap(d[i - 1], d[j]); }
    double err = 0; size_t n = d.size() / batch; atomic<int> go{0}, done{0}; double e2 = 0; thread t([&] { for (size_t b = 0; b < n; b++) { while (go.load() <= (int)b) ; for (int k = batch / 2; k < batch; k++) e2 += back(w, g[1], d[b * batch + k], 1.f / batch); done++; } });
    for (size_t b = 0; b < n; b++) { go++; for (int k = 0; k < batch / 2; k++) err += back(w, g[0], d[b * batch + k], 1.f / batch); while (done.load() <= (int)b) ; float *A = (float*)&g[0], *B = (float*)&g[1]; for (size_t i = 0; i < sizeof(Net) / 4; i++) { A[i] += B[i]; B[i] = 0; } o.step(w, g[0], lr); }
    t.join(); return (err + e2) / (n * batch);
}
static int seats(Rng& r) { static const char* only = getenv("SEATS"); if (only) return atoi(only); int k = r.below(100); return k < 25 ? 2 : k < 60 ? 3 : k < 85 ? 4 : 5; }
static float util(const Game& g, int me) { float s = 0; for (int p = 0; p < g.players; p++) if (p != me) s += g.score[p]; return (s / (g.players - 1) - g.score[me]) / 10; }
// rounds of the rules-based players: they play loosely up to a random turn, then properly; the rest of the round is recorded
static void warm(const League& l, uint64_t seed, int rounds, vector<Sample>& out) {
    Rng r(seed); vector<Planner> loose, good; for (auto& e : l) { loose.emplace_back(e.p, 5); if (e.name == "Table rules" || e.name == "Champion") good.emplace_back(e.p); }
    for (int q = 0; q < rounds; q++) { Game g; g.deal(seats(r), 0, r); int T = r.below(14 * g.players), G = r.below(good.size()); size_t from = out.size(); vector<int8_t> who;
        for (int t = 0; !g.over; t++) { Planner& p = t < T && r.below(3) == 0 ? loose[r.below(loose.size())] : good[G]; int me = g.turn; if (t >= T && g.ender < 0) { out.emplace_back(); state(out.back(), g, me, 1, g.top()); who.push_back(me); 
                int slot = p.take(g), card; if (slot >= 0) { out.pop_back(); who.pop_back(); card = g.pile[--g.pileN]; } else { card = g.draw(r); slot = p.place(g, card); } finishTurn(g, p, card, slot); }
            else playTurn(g, p, r); if (t >= T - 1 && g.ender < 0 && !g.over) { out.emplace_back(); state(out.back(), g, me, 0, g.top()); who.push_back(me); } }
        for (size_t k = from; k < out.size(); k++) out[k].y = util(g, who[k - from]); }
}
static void self(const Net& w, const League& l, const Params& base, uint64_t seed, int rounds, float lambda, vector<Sample>& out, int most) {
    Rng r(seed); vector<Deep> d; for (int p = 0; p < MAX_PLAYERS; p++) d.emplace_back(w, base, most, 40, seed + p); vector<Planner> any; for (auto& e : l) { any.emplace_back(e.p, 0); any.emplace_back(e.p, 2.5); } Planner table(base);
    for (int q = 0; q < rounds; q++) { Game g; int n = seats(r); g.deal(n, r.below(n), r); Player* at[MAX_PLAYERS]; bool mine[MAX_PLAYERS]; bool pure = r.below(2); for (int p = 0; p < n; p++) { int k = r.below(10); mine[p] = pure || k < 5 || p == 0; at[p] = mine[p] ? (Player*)&d[p] : k < 7 ? (Player*)&table : (Player*)&any[r.below(any.size())]; } for (int p = n - 1; p > 0; p--) { int k = r.below(p + 1); swap(at[p], at[k]); swap(mine[p], mine[k]); }
        int early = r.below(4) ? 0 : r.below(8 * n); vector<Sample> s[MAX_PLAYERS]; 
        for (int t = 0; !g.over; t++) { int me = g.turn; Player& p = t < early && r.below(3) == 0 ? (Player&)any[r.below(any.size())] : *at[me]; bool rec = mine[me] && t >= early && g.ender < 0;
            if (rec) { s[me].emplace_back(); state(s[me].back(), g, me, 1, g.top()); } int slot = p.take(g), card; if (slot >= 0) { if (rec) s[me].pop_back(); card = g.pile[--g.pileN]; } else { card = g.draw(r); slot = p.place(g, card); } finishTurn(g, p, card, slot);
            if (rec && g.ender < 0 && !g.over) { s[me].emplace_back(); state(s[me].back(), g, me, 0, g.top()); } }
        for (int p = 0; p < n; p++) { float G = util(g, p); for (int k = (int)s[p].size() - 1; k >= 0; k--) { s[p][k].y = G; G = lambda * G + (1 - lambda) * value(w, s[p][k]); } for (auto& x : s[p]) out.push_back(x); } }
}
// games to 100 between one hero and copies of a rival, the same deals for each hero
struct Tally { double games = 0, lead = 0, lead2 = 0, wins = 0, w2 = 0, rounds = 0, out = 0; };
template <class M> static Tally duel(M make, const Params& foe, int players, int games, uint64_t seed) {
    vector<Tally> t(2); atomic<int> next{0}; auto run = [&](int id) { auto hero = make(id); vector<Planner> o(MAX_PLAYERS, Planner(foe)); for (int i; (i = next++) < games;) { int m = i % players, start = i / players % players, tot[MAX_PLAYERS] = {}, high = 0; Rng r(seed + i); Game g; Player* at[MAX_PLAYERS]; for (int p = 0; p < players; p++) at[p] = p == m ? (Player*)&*hero : &o[p];
            while (high < 100) { g.deal(players, start, r); playRound(g, at, r); if (g.ender >= 0) start = g.ender; for (int p = 0; p < players; p++) high = max(high, tot[p] += g.score[p]); double x = util(g, m) * 10; t[id].lead += x; t[id].lead2 += x * x; t[id].rounds++; t[id].out += g.ender == m; }
            int low = *min_element(tot, tot + players); double x = tot[m] == low ? 1. / count(tot, tot + players, low) : 0; t[id].wins += x; t[id].w2 += x * x; t[id].games++; } };
    thread b(run, 1); run(0); b.join(); Tally s = t[0]; s.games += t[1].games; s.lead += t[1].lead; s.lead2 += t[1].lead2; s.wins += t[1].wins; s.w2 += t[1].w2; s.rounds += t[1].rounds; s.out += t[1].out; return s;
}
static void show(const char* n, int players, const Tally& s) { double w = s.wins / s.games, m = s.lead / s.rounds; printf("%-18s %dp: wins %.1f%% +-%.1f of %.0f games; ahead by %+.2f +-%.2f a round; goes out %.0f%%\n", n, players, 100 * w, 196 * sqrt((s.w2 / s.games - w * w) / s.games), s.games, m, 1.96 * sqrt((s.lead2 / s.rounds - m * m) / s.rounds), 100 * s.out / s.rounds); fflush(stdout); }
int main(int ac, char** av) {
    string cmd = av[1]; League l = loadLeague("strategies.txt"); Params base = find(l, "Table rules").p; static Net w; Rng r(time(0)); auto num = [&](int i, double d) { return ac > i ? atof(av[i]) : d; };
    if (cmd == "warm") { // file seconds lr0 lr1
        if (!w.load(av[2])) w.init(1); static Adam o; double t0 = now(), secs = num(3, 60), a = num(4, 1e-3), z = num(5, 1e-4); long seen = 0; double last = t0; uint64_t s = r.next();
        while (now() - t0 < secs) { vector<Sample> d[2]; thread t([&] { warm(l, s + 1, 1500, d[1]); }); warm(l, s, 1500, d[0]); t.join(); s += 2; d[0].insert(d[0].end(), d[1].begin(), d[1].end()); double e = fit(w, o, d[0], 512, a * pow(z / a, (now() - t0) / secs), r); seen += d[0].size(); if (now() - last > 30) { last = now(); printf("%.0fs %ldk samples, error %.4f\n", last - t0, seen / 1000, e); fflush(stdout); w.save(av[2]); } } w.save(av[2]); }
    if (cmd == "self") { // in out seconds lr0 lr1 lambda
        w.load(av[2]); static Adam o; double t0 = now(), secs = num(4, 60), a = num(5, 3e-4), z = num(6, 3e-5), lam = num(7, .8); long seen = 0; double last = t0; uint64_t s = r.next(); vector<Sample> pool;
        while (now() - t0 < secs) { vector<Sample> d[2]; thread t([&] { self(w, l, base, s + 1, 60, lam, d[1], 3); }); self(w, l, base, s, 60, lam, d[0], 3); t.join(); s += 2; for (auto& x : d) pool.insert(pool.end(), x.begin(), x.end()); seen += d[0].size() + d[1].size(); if (pool.size() > 200000) pool.erase(pool.begin(), pool.begin() + (pool.size() - 160000));
            vector<Sample> b; for (int k = 0; k < 16384; k++) b.push_back(pool[r.below(pool.size())]); double e = fit(w, o, b, 512, a * pow(z / a, (now() - t0) / secs), r); if (now() - last > 60) { last = now(); printf("%.0fs %ldk positions, error %.4f\n", last - t0, seen / 1000, e); fflush(stdout); w.save(av[3]); } } w.save(av[3]); }
    if (cmd == "duel") { // file players games most tries
        w.load(av[2]); int p = num(3, 3), n = num(4, 600), m = num(5, 6), k = num(6, 200); double t0 = now(); auto t = duel([&](int i) { return make_unique<Deep>(w, base, m, k, 77 + i); }, base, p, n, 123456); show(av[2], p, t); printf("   %.2f ms a turn\n", (now() - t0) * 2000 / (t.rounds * 16)); }
    if (cmd == "ahead") { // file players games most futures cycles keep trust deep
        w.load(av[2]); int p = num(3, 3), n = num(4, 100); double t0 = now(); auto t = duel([&](int i) { return make_unique<Ahead>(w, base, (int)num(5, 5), 100, (int)num(6, 60), (int)num(7, 1), (int)num(8, 3), num(9, 20), num(10, 0) > 0, 77 + i); }, base, p, n, 123456); string nm = "ahead"; for (int i = 5; i < ac; i++) nm += string(" ") + av[i]; show(nm.c_str(), p, t); printf("   %.1f ms a turn\n", (now() - t0) * 2000 / (t.rounds * 16)); }
    if (cmd == "plain") { int p = num(2, 3), n = num(3, 600); for (auto& e : l) if (e.name == "Table rules" || e.name == "Champion") show(e.name.c_str(), p, duel([&](int) { return make_unique<Planner>(e.p); }, base, p, n, 123456)); }
}
