// fb.cpp - measurements for the rollout player. Seats are named by short specs:
//   expert | plan:<strategy name> | human1 human2 human3 | net:<file> | roll:<key=value,...>
#define main other
#include "train.cpp"
#undef main
#include "roll.h"
#include <map>
static League L; static Params BASE; static std::map<string, Net*> nets; static WinModel WM;
static Params named(const string& n) { return find(L, n).p; }
static Params outs(double a, double c) { Params p = BASE; p.out_points = a; p.out_lead = c; return p; }
static unique_ptr<Player> make(const string& spec, uint64_t seed) {
    if (spec == "expert") return make_unique<Planner>(BASE);
    if (spec == "human1") return make_unique<Planner>(outs(20, 5), 0);
    if (spec == "human2") return make_unique<Planner>(outs(30, 2), 0);
    if (spec == "human3") return make_unique<Planner>(outs(30, 2), 1.5);
    if (spec == "racer1") { Params p = outs(35, 2); p.hidden_early = 18; p.hidden_late = 9; return make_unique<Planner>(p, 1.0); }
    if (spec == "racer2") { Params p = outs(40, 0); p.hidden_early = 22; p.hidden_late = 11; p.switch_at = 4; return make_unique<Planner>(p, 2.0); }
    if (spec == "racer3") { Params p = outs(30, 3); p.hidden_early = 18; p.hidden_late = 9; p.fade = 4; return make_unique<Planner>(p, 0); }
    if (spec == "human4") return make_unique<Planner>(outs(40, 0), 2.5);
    if (spec.rfind("custom:", 0) == 0) { Params p = BASE; double noise = 0; string rest = spec.substr(7); for (istringstream s(rest); getline(s, rest, ',');) { size_t q = rest.find('='); string k = rest.substr(0, q); double v = atof(rest.substr(q + 1).c_str()); if (k == "noise") noise = v; else p.*field(k).at = v; } return make_unique<Planner>(p, noise); }
    if (spec.rfind("plan:", 0) == 0) return make_unique<Planner>(named(spec.substr(5)));
    if (spec.rfind("net:", 0) == 0) { string f = spec.substr(4); if (!nets.count(f)) { Net* w = (Net*)aligned_alloc(64, (sizeof(Net) + 63) / 64 * 64); if (!w->load(f.c_str())) { fprintf(stderr, "no net %s\n", f.c_str()); exit(1); } nets[f] = w; } return make_unique<Deep>(*nets[f], BASE, 6, 50, seed); }
    if (spec.rfind("roll", 0) == 0) { RollCfg c; int useNet = 0, fast = 0; Params mine = BASE; vector<Params> riv{BASE}; string rest = spec.size() > 5 ? spec.substr(5) : "";
        for (istringstream s(rest); getline(s, rest, ',');) { size_t q = rest.find('='); string k = rest.substr(0, q); double v = atof(rest.substr(q + 1).c_str());
            if (k == "B") c.budget = v; else if (k == "K") c.most = v; else if (k == "z") c.z = v; else if (k == "u") c.util = v; else if (k == "kinds") c.kinds = v; else if (k == "gap") c.gap = v; else if (k == "late") c.late = v; else if (k == "sync") c.sync = v; else if (k == "stop") c.stop = v; else if (k == "net") useNet = v;
            else if (k == "self") mine = v == 1 ? outs(30, 2) : v == 2 ? outs(25, 0) : v == 3 ? outs(40, 0) : BASE;
            else if (k == "fast") { fast = v; }
            else if (k == "mix") { c.mix = v; if (v == 1) riv = {BASE, outs(30, 2), outs(40, 0), named("Champion")}; if (v == 2) riv = {BASE, BASE, outs(30, 2), outs(40, 0)}; if (v == 3) riv = {outs(30, 2)}; }
            else { fprintf(stderr, "unknown key %s\n", k.c_str()); exit(1); } }
        if (fast) { mine.take_late = 0; for (auto& x : riv) x.take_late = 0; } auto p = make_unique<Roll>(BASE, mine, riv, c, seed); p->wm = &WM; if (useNet) p->outer = make("net:s3.net", seed + 7).release(); return p; }
    fprintf(stderr, "unknown seat %s\n", spec.c_str()); exit(1);
}
struct Sum { double n = 0, me = 0, oth = 0, d = 0, d2 = 0, out = 0, w = 0, w2 = 0, games = 0, secs = 0, turns = 0; long sims = 0, dec = 0, over = 0; };
// hero in one seat against copies of foe; games to 100 (or single rounds), same deals for any hero with the same seed
static Sum match(const string& hero, const string& foe, int n, int games, uint64_t seed, bool single, int threads) {
    vector<Sum> t(threads); atomic<int> next{0};
    auto run = [&](int id) { auto h = make(hero, 1000 + id); vector<unique_ptr<Player>> o; for (int p = 0; p < n; p++) o.push_back(make(foe, 2000 + id * 10 + p)); Roll* hr = dynamic_cast<Roll*>(h.get()); Sum& s = t[id];
        for (int i; (i = next++) < games;) { int m = i % n, start = i / n % n, tot[MAX_PLAYERS] = {}, high = 0; Rng r(seed + i); Game g; Player* at[MAX_PLAYERS]; for (int p = 0; p < n; p++) at[p] = p == m ? h.get() : o[p].get();
            do { g.deal(n, start, r); if (hr) hr->totals(tot, n);
                while (!g.over) { if (g.turn == m) { double t0 = now(); playTurn(g, *at[m], r); s.secs += now() - t0; s.turns++; } else playTurn(g, *at[g.turn], r); }
                if (g.ender >= 0) start = g.ender; for (int p = 0; p < n; p++) high = max(high, tot[p] += g.score[p]);
                double x = 0; for (int p = 0; p < n; p++) if (p != m) x += g.score[p] / (n - 1.); s.me += g.score[m]; s.oth += x; x -= g.score[m]; s.d += x; s.d2 += x * x; s.n++; s.out += g.ender == m; } while (!single && high < 100);
            int low = *min_element(tot, tot + n); double x = tot[m] == low ? 1. / count(tot, tot + n, low) : 0; s.w += x; s.w2 += x * x; s.games++; }
        if (hr) { s.sims = hr->sims; s.dec = hr->decisions; s.over = hr->overruled; } };
    vector<thread> th; for (int k = 1; k < threads; k++) th.emplace_back(run, k); run(0); for (auto& x : th) x.join();
    Sum s; for (auto& x : t) { s.n += x.n; s.me += x.me; s.oth += x.oth; s.d += x.d; s.d2 += x.d2; s.out += x.out; s.w += x.w; s.w2 += x.w2; s.games += x.games; s.secs += x.secs; s.turns += x.turns; s.sims += x.sims; s.dec += x.dec; s.over += x.over; } return s;
}
static void report(const string& hero, const string& foe, int n, const Sum& s, bool single) {
    double m = s.d / s.n, w = s.w / s.games;
    printf("%-34s vs %d %-12s", hero.c_str(), n - 1, foe.c_str());
    if (!single) printf(" wins %.1f%% +-%.1f (even %.0f%%) of %.0f;", 100 * w, 196 * sqrt(max(0., s.w2 / s.games - w * w) / s.games), 100. / n, s.games);
    printf(" ahead %+.2f +-%.2f a round (%.0f); me %.1f others %.1f; out %.0f%%; %.2f ms a turn", m, 1.96 * sqrt((s.d2 / s.n - m * m) / s.n), s.n, s.me / s.n, s.oth / s.n, 100 * s.out / s.n, 1000 * s.secs / s.turns);
    if (s.dec) printf("; %.0f sims a turn, overruled %.0f%%", (double)s.sims / s.turns, 100. * s.over / s.dec); puts(""); fflush(stdout);
}
// the leak test: the same decision asked twice, the second time with every unseen card dealt differently
struct Leak : Player { Roll& in; Rng mess{4242}; long asked = 0, differ = 0; Leak(Roll& r) : in(r) {}
    Game scrambled(const Game& g) { Game f = g; int8_t* un[DECK]; int n = 0; for (int p = 0; p < f.players; p++) for (int i = 0; i < CARDS; i++) if (f.board[p].see[i] == HIDDEN) un[n++] = &f.board[p].card[i]; for (int p = 0; p < f.players; p++) for (int i = 0; i < f.sn[p]; i++) un[n++] = &f.st[p][i]; while (n > 1) { int k = mess.below(n--); swap(*un[k], *un[n]); } for (int i = 0; i < DECK; i++) f.deck[i] = mess.below(15) - 2; return f; }
    template <class F> int both(const Game& g, F f) { Deep* d = dynamic_cast<Deep*>(in.outer); Rng keep = in.r, dk = d ? d->r : keep; int a = f(g); Rng after = in.r, da = d ? d->r : keep; in.r = keep; if (d) d->r = dk; Game x = scrambled(g); int b = f(x); in.r = after; if (d) d->r = da; asked++; differ += a != b; return a; }
    int take(const Game& g) override { return both(g, [&](const Game& x) { return in.take(x); }); }
    int place(const Game& g, int v) override { return both(g, [&](const Game& x) { return in.place(x, v); }); }
    int second(const Game& g, int v, int from) override { return both(g, [&](const Game& x) { return in.second(x, v, from); }); }
    bool downFirst(const Game& g, const View& a, const View& b) override { return both(g, [&](const Game& x) { return (int)in.downFirst(x, a, b); }); } };
// tau of the win model: games between mixed planners, every state after a round with who won in the end
static void fitWin(int games) {
    vector<Params> pool{BASE, BASE, outs(30, 2), outs(40, 0), named("Champion")}; FILE* f = fopen("win.txt", "w");
    for (int n = 2; n <= MAX_PLAYERS; n++) { struct St { int t[MAX_PLAYERS]; int win; }; vector<St> all[21]; Rng r(31337 + n); vector<vector<Planner>> pl; for (auto& p : pool) pl.emplace_back(MAX_PLAYERS, Planner(p)); vector<Planner> noisy; for (auto& p : pool) noisy.emplace_back(p, 2.0);
        for (int i = 0; i < games; i++) { int tot[MAX_PLAYERS] = {}, high = 0, start = r.below(n); Game g; Player* at[MAX_PLAYERS]; for (int p = 0; p < n; p++) at[p] = r.below(4) ? (Player*)&pl[r.below(pl.size())][p] : (Player*)&noisy[r.below(noisy.size())]; vector<St> seen;
            while (high < 100) { St s; for (int p = 0; p < n; p++) s.t[p] = tot[p]; seen.push_back(s); g.deal(n, start, r); playRound(g, at, r); if (g.ender >= 0) start = g.ender; for (int p = 0; p < n; p++) high = max(high, tot[p] += g.score[p]); }
            int low = *min_element(tot, tot + n); vector<int> w; for (int p = 0; p < n; p++) if (tot[p] == low) w.push_back(p); for (auto& s : seen) { s.win = w[r.below(w.size())]; int h = 0; for (int p = 0; p < n; p++) h = max(h, s.t[p]); all[max(0, h) / 5].push_back(s); } }
        for (int b = 0; b < 20; b++) { double bestT = 20, bestL = -1e18; for (double T = 3; T < 400; T *= 1.04) { double ll = 0; for (auto& s : all[b]) { double z = 0; for (int p = 0; p < n; p++) z += exp((s.t[s.win] - s.t[p]) / T); ll -= log(z); } if (ll > bestL) { bestL = ll; bestT = T; } } WM.tau[n][b] = bestT; fprintf(f, "%d %d %.2f %zu\n", n, b, bestT, all[b].size()); } }
    fclose(f);
}
static bool loadWin() { FILE* f = fopen("win.txt", "r"); if (!f) return false; int n, b; float t; long c; while (fscanf(f, "%d %d %f %ld", &n, &b, &t, &c) == 4) WM.tau[n][b] = t; fclose(f); for (int n = 2; n <= MAX_PLAYERS; n++) { float raw[20]; for (int b = 0; b < 20; b++) raw[b] = min(40.f, max(8.f, WM.tau[n][b])); for (int b = 0; b < 20; b++) { float s = 0; int k = 0; for (int j = max(1, b - 2); j <= min(19, b + 2); j++) { s += raw[j]; k++; } WM.tau[n][b] = s / k; } WM.tau[n][20] = WM.tau[n][19]; } WM.on = true; return true; }

// How much does each kind of decision give up, and how noisy is a paired comparison? Positions from Expert games; every option meets the same futures.
// The best option is picked on half the futures and judged on the other half, so luck in picking doesn't count.
struct Study : Player { Roll& in; int N; Rng dice{777}; double every; struct Row { double n = 0, gain = 0, gain2 = 0, sdAll = 0, sdMe = 0, k = 0, opts = 0, best = 0; } t[3][4]; Study(Roll& r, int n, double e) : in(r), N(n), every(e) {}
    void look(const Game& g, int kind, int card, int from, vector<Roll::Opt> o, int usual) {
        if (o.size() < 2 || in.quiet(g) || dice.below(1000) >= every * 1000) return; int h = g.mine().hidden, ph = g.ender >= 0 ? 3 : h > 12 ? 0 : h > 4 ? 1 : 2, me = g.turn; size_t u = 0; for (size_t i = 0; i < o.size(); i++) if (o[i].slot == usual) u = i;
        vector<vector<double>> v(o.size()), mine(o.size());
        for (int k = 0; k < N; k++) { Game base = g; Rng z(dice.next()); Roll::imagine(base, z, kind ? card : EMPTY); uint64_t s1 = z.next(); for (size_t i = 0; i < o.size(); i++) { v[i].push_back(in.playOut(base, kind, card, from, o[i].slot, s1, 0)); mine[i].push_back(in.lastMine); } }
        Row& r = t[kind][ph]; r.n++; r.opts += o.size(); double g2 = 0;
        for (int half = 0; half < 2; half++) { size_t b = u; double bm = -1e9; for (size_t i = 0; i < o.size(); i++) { double m = 0; for (int k = half; k < N; k += 2) m += v[i][k] - v[u][k]; if (m > bm) { bm = m; b = i; } } double m = 0; for (int k = 1 - half; k < N; k += 2) m += v[b][k] - v[u][k]; g2 += m / (N / 2) / 2; r.best += (b != u) * .5; }
        r.gain += g2; r.gain2 += g2 * g2;
        for (size_t i = 0; i < o.size(); i++) if (i != u) { double d = 0, d2 = 0, e = 0, e2 = 0; for (int k = 0; k < N; k++) { double x = v[i][k] - v[u][k], y = mine[i][k] - mine[u][k]; d += x; d2 += x * x; e += y; e2 += y * y; } r.sdAll += sqrt(max(0., d2 / N - d * d / N / N)); r.sdMe += sqrt(max(0., e2 / N - e * e / N / N)); r.k++; }
        (void)me;
    }
    int take(const Game& g) override { int usual = in.guide.take(g); vector<Roll::Opt> o; o.push_back({Roll::DRAW, 0}); in.firsts(g, g.top(), o); look(g, 0, g.top(), 0, o, usual < 0 ? Roll::DRAW : usual); return usual; }
    int place(const Game& g, int v) override { int usual = in.guide.place(g, v); vector<Roll::Opt> o; o.push_back({-1, 0}); in.firsts(g, v, o); look(g, 1, v, 0, o, usual); return usual; }
    int second(const Game& g, int v, int from) override { int usual = in.guide.second(g, v, from); vector<Roll::Opt> o; in.seconds(g, v, from, o); look(g, 2, v, from, o, usual); return usual; }
    bool downFirst(const Game& g, const View& a, const View& b) override { return in.guide.downFirst(g, a, b); } };
static void study(const string& hero, int n, int rounds, int N, double every) {
    auto h = make(hero, 5); Roll* hr = dynamic_cast<Roll*>(h.get()); Study st(*hr, N, every); vector<Planner> o(MAX_PLAYERS, Planner(BASE)); Rng r(4321); double turns = 0;
    for (int i = 0; i < rounds; i++) { Game g; g.deal(n, i % n, r); while (!g.over) { if (g.turn == 0) { playTurn(g, st, r); turns++; } else playTurn(g, o[g.turn], r); } }
    const char* kind[] = {"take or draw", "first card (drawn)", "second card"}; const char* phase[] = {"13+ hidden", "5-12 hidden", "1-4 hidden", "last turn"}; double total = 0;
    printf("%dp, %d futures per option, objective %s. Gain = points a decision that the best option (picked on half the futures, judged on the other) has over Expert's choice\n", n, N, hr->c.util ? "win chance x100" : "round margin");
    for (int k = 0; k < 3; k++) for (int p = 0; p < 4; p++) { auto& x = st.t[k][p]; if (x.n < 1) continue; double m = x.gain / x.n, se = sqrt(max(0., x.gain2 / x.n - m * m) / x.n), per = x.n / every / rounds; total += m * per;
        printf("%-20s %-12s: %5.0f studied, %.2f a round; gain %+.3f +-%.3f each = %+.3f a round; other option best %.0f%%; options %.1f; SD of a paired difference %.1f (my own score alone %.1f)\n", kind[k], phase[p], x.n, per, m, 1.96 * se, m * per, 100 * x.best / x.n, x.opts / x.n, x.sdAll / x.k, x.sdMe / x.k); }
    printf("total %+.2f a round\n", total);
}
int main(int ac, char** av) {
    L = loadLeague("strategies.txt"); BASE = find(L, "Table rules").p; string cmd = av[1]; loadWin();
    if (cmd == "fitwin") { fitWin(atoi(av[2])); return 0; }
    if (cmd == "rounds" || cmd == "games") { // hero foe players count seed [threads]
        int n = atoi(av[4]), k = atoi(av[5]); uint64_t seed = ac > 6 ? atoll(av[6]) : 700000; int th = ac > 7 ? atoi(av[7]) : 1; bool single = cmd == "rounds";
        report(av[2], av[3], n, match(av[2], av[3], n, k, seed, single, th), single); return 0; }
    if (cmd == "study") { study(av[2], atoi(av[3]), atoi(av[4]), atoi(av[5]), atof(av[6])); return 0; }
    if (cmd == "dbg") { RollCfg c; Roll R(BASE, BASE, {BASE}, c, 1); vector<Planner> o(5, Planner(BASE)); Rng r(5); Game g; g.deal(3, 0, r); for (int k = 0; k < atoi(av[2]); k++) playTurn(g, o[g.turn], r);
  vector<Roll::Opt> op; op.push_back({Roll::DRAW, 0}); R.firsts(g, g.top(), op); printf("top %d, options:", g.top()); for (auto& x : op) printf(" %d", x.slot); puts("");
  for (int k = 0; k < 12; k++) { Game base = g; Rng z(100 + k); Roll::imagine(base, z); uint64_t s1 = z.next(); for (auto& x : op) { double a = R.playOut(base, 0, g.top(), 0, x.slot, s1, 0), b = R.playOut(base, 0, g.top(), 0, x.slot, s1, 0); printf(" %6.1f%s(%4.0f)", a, a == b ? "" : "!", R.lastMine); } puts(""); } return 0; }
    if (cmd == "speed") { RollCfg c; Roll R(BASE, BASE, {BASE}, c, 1); Params q = BASE; if (ac > 2) q.take_late = 0; vector<Planner> o(5, Planner(q)); Rng r(5); for (int T : {6, 24, 36}) { Game g; g.deal(3, 0, r); for (int k = 0; k < T && !g.over; k++) playTurn(g, o[g.turn], r); if (g.over) continue;
        double t0 = now(); long turns = 0; for (int k = 0; k < 2000; k++) { Game base = g; Rng z(100 + k); Roll::imagine(base, z); Game f = base; int t1 = f.turns; while (!f.over) playTurn(f, o[f.turn], z); turns += f.turns - t1; } double a = now() - t0;
        t0 = now(); for (int k = 0; k < 2000; k++) { Game base = g; Rng z(100 + k); Roll::imagine(base, z); R.playOut(base, 0, g.top(), 0, Roll::DRAW, 5, 0); } printf("after %d turns: plain rollout %.3f ms (%.1f turns, %.1f us a turn); playOut %.3f ms\n", T, a / 2, turns / 2000., a * 1e6 / turns, (now() - t0) / 2); } return 0; }
    if (cmd == "leak") { // hero players rounds
        int n = atoi(av[3]), k = atoi(av[4]); auto h = make(av[2], 5); Roll* hr = dynamic_cast<Roll*>(h.get()); Leak lk(*hr); vector<Planner> o(MAX_PLAYERS, Planner(BASE)); Rng r(99);
        for (int i = 0; i < k; i++) { Game g; g.deal(n, i % n, r); while (!g.over) { if (g.turn == 0) playTurn(g, lk, r); else playTurn(g, o[g.turn], r); } }
        printf("leak test %s %dp: %ld decisions asked twice with unseen cards dealt differently, %ld differ\n", av[2], n, lk.asked, lk.differ); return 0; }
}
