// roll.h - plays by trying its options on many imagined futures. Unseen cards are dealt again from what is public
// (the counts of cards not showing), every option meets the same futures, and the rules-based planner plays the rest
// of the round in every seat. Options are thinned by halving so the futures go where the choice is close.
#pragma once
#include "planner.h"
#include <vector>

// Chance of winning the game to 100 from the totals after a round. P(p) ~ exp(-total_p / tau), tau by how far the highest total is.
struct WinModel {
    float tau[MAX_PLAYERS + 1][21]; bool on = false;
    WinModel() { for (auto& a : tau) for (float& x : a) x = 20; }
    double win(const int* tot, int players, int me) const {
        int high = 0, low = 1 << 30; for (int p = 0; p < players; p++) { high = std::max(high, tot[p]); low = std::min(low, tot[p]); }
        if (high >= 100) { int n = 0; for (int p = 0; p < players; p++) n += tot[p] == low; return tot[me] == low ? 1. / n : 0; }
        float t = tau[std::min(players, MAX_PLAYERS)][std::max(0, high) / 5]; double s = 0; for (int p = 0; p < players; p++) s += std::exp((tot[me] - tot[p]) / t); return 1 / s;
    }
};

struct RollCfg {
    int budget = 200;      // futures per decision, shared between the options
    int most = 5;          // options looked at
    double z = 0;          // overrule the planner only if better by this many standard errors
    int util = 0;          // 0: points ahead of the others' average, 1: chance of winning the game
    int kinds = 15;        // which decisions to search: 1 take or draw, 2 first card, 4 second card, 8 last turn of the round
    int mix = 0;           // 1: rivals in the futures are a mix of styles
    double gap = 99;       // skip options the planner thinks are this many points worse than its best
    int sync = 0;          // 1: in the futures every player's k-th turn meets the same deck card whether or not earlier ones were drawn
    double stop = 0;       // stop early once the planner's choice leads every other by this many standard errors (0: never)
    int late = 99;         // only search when I or a rival have this many hidden cards or fewer
};

class Roll : public Player {
public:
    Planner guide, self; Player* outer = nullptr; /* plays the turns that are not searched (default: the planner) */ std::vector<std::vector<Planner>> seat; Rng r; RollCfg c; const WinModel* wm = nullptr; int tot[MAX_PLAYERS] = {}; long sims = 0, decisions = 0, overruled = 0; double lastMine = 0;
    static constexpr int DRAW = -50;
    Roll(const Params& base, const Params& mine, const std::vector<Params>& rivals, RollCfg cfg, uint64_t seed) : guide(base), self(mine), r(seed), c(cfg) { for (auto& p : rivals) seat.emplace_back(MAX_PLAYERS, Planner(p)); }
    void totals(const int* t, int n) { for (int p = 0; p < n; p++) tot[p] = t[p]; }

    // Deals every card that cannot be seen again, from the public counts alone: nothing of the true hidden cards or deck order survives.
    static void imagine(Game& g, Rng& z, int inHand = EMPTY) {
        int cnt[VALUES]; for (int v = 0; v < VALUES; v++) cnt[v] = COUNT[v]; if (inHand < HIDDEN) cnt[inHand + 2]--; for (int k = 0; k < g.pileN; k++) cnt[g.pile[k] + 2]--;
        int need = 0; for (int p = 0; p < g.players; p++) { need += g.sn[p]; for (int i = 0; i < CARDS; i++) { int8_t s = g.board[p].see[i]; if (s < HIDDEN) cnt[s + 2]--; else if (s == HIDDEN) need++; } }
        int8_t un[DECK]; int n = 0; for (int v = 0; v < VALUES; v++) for (int k = 0; k < cnt[v]; k++) un[n++] = v - 2;
        if (n != need) { fprintf(stderr, "imagine: %d unseen, %d places\n", n, need); abort(); }
        for (int k = n; k > 1; k--) std::swap(un[k - 1], un[z.below(k)]);
        n = 0; for (int p = 0; p < g.players; p++) for (int i = 0; i < CARDS; i++) if (g.board[p].see[i] == HIDDEN) g.board[p].card[i] = un[n++];
        for (int p = 0; p < g.players; p++) for (int i = 0; i < g.sn[p]; i++) g.st[p][i] = un[n++];
        memset(g.deck, 0, sizeof g.deck);
    }
    double value(const Game& f, int me) const {
        if (c.util == 1 && wm) { int t[MAX_PLAYERS]; for (int p = 0; p < f.players; p++) t[p] = tot[p] + f.score[p]; return wm->win(t, f.players, me) * 100; }
        double s = 0; for (int p = 0; p < f.players; p++) if (p != me) s += f.score[p]; return s / (f.players - 1) - f.score[me];
    }
    double playOut(const Game& base, int kind, int card, int from, int x, uint64_t s, int model) {
        Game f = base; Rng z(s); int me = f.turn; std::vector<Planner>& o = seat[model];
        if (kind == 0) { if (x == DRAW) { int cd = f.draw(z); finishTurn(f, self, cd, self.place(f, cd)); } else { int cd = f.pile[--f.pileN]; finishTurn(f, self, cd, x); } }
        else if (kind == 1) finishTurn(f, self, card, x);
        else { bool cl = from < 0; int cd = card; if (x >= 0) { cd = f.replace(x, cd); if (f.removeSets(me, &self, NoLog())) cl = true; } f.pile[f.pileN++] = cd; if (cl) for (int j = 0, m = f.pileN - 1; j < SET; j++, m--) std::swap(f.pile[m], f.pile[m - 1]); f.endTurn(); }
        int k[MAX_PLAYERS], n0[MAX_PLAYERS]; if (c.sync) for (int p = 0; p < f.players; p++) { n0[p] = base.sn[p]; k[p] = 0; } if (c.sync) k[me] = 1;
        while (!f.over) { int p = f.turn; if (c.sync) { int want = n0[p] - k[p]++; if (want >= 1 && f.sn[p] > want) { f.deckN -= f.sn[p] - want; f.sn[p] = want; } } if (p == me) playTurn(f, self, z); else playTurn(f, o[p], z); }
        sims++; lastMine = -f.score[me]; return value(f, me);
    }
    struct Opt { int slot; double prior; std::vector<float> v; double sum = 0; };
    int pick(const Game& g, int kind, int card, int from, std::vector<Opt>& o, int usual) {
        if (o.size() < 2) return o[0].slot;
        decisions++; uint64_t s0 = r.next(); std::vector<int> alive; for (size_t i = 0; i < o.size(); i++) alive.push_back(i);
        int rounds = 0; for (size_t m = o.size(); m > 1; m = (m + 1) / 2) rounds++; int done = 0, left = c.budget;
        for (int rd = 0; rd < rounds; rd++) {
            int n = std::max(4, left / ((rounds - rd) * (int)alive.size()));
            for (int k = done; k < done + n; k++) { Game base = g; Rng z(s0 + k); imagine(base, z, kind ? card : EMPTY); uint64_t s1 = z.next(); int model = seat.size() > 1 ? z.below(seat.size()) : 0;
                for (int i : alive) { float v = playOut(base, kind, card, from, o[i].slot, s1, model); o[i].v.push_back(v); o[i].sum += v; } }
            done += n; left -= n * alive.size();
            std::sort(alive.begin(), alive.end(), [&](int a, int b) { return o[a].sum > o[b].sum; });
            if (c.stop > 0 && o[alive[0]].slot == usual && rd + 1 < rounds) { bool clear = true; for (size_t j = 1; j < alive.size() && clear; j++) { double d = 0, d2 = 0; for (int q = 0; q < done; q++) { double x = o[alive[0]].v[q] - o[alive[j]].v[q]; d += x; d2 += x * x; } d /= done; clear = d > c.stop * std::sqrt(std::max(1e-12, d2 / done - d * d) / done); } if (clear) return usual; }
            if (alive.size() > 1) alive.resize((alive.size() + 1) / 2);
        }
        int best = alive[0], u = -1; for (size_t i = 0; i < o.size(); i++) if (o[i].slot == usual) u = i;
        if (c.z > 0 && u >= 0 && u != best) { size_t n = std::min(o[u].v.size(), o[best].v.size()); double d = 0, d2 = 0; for (size_t k = 0; k < n; k++) { double x = o[best].v[k] - o[u].v[k]; d += x; d2 += x * x; } d /= n; double se = std::sqrt(std::max(1e-12, d2 / n - d * d) / n); if (d < c.z * se) best = u; }
        if (u >= 0 && best != u) overruled++;
        return o[best].slot;
    }
    bool quiet(const Game& g) const { int h = g.mine().hidden; for (int p = 0; p < g.players; p++) h = std::min(h, g.board[p].hidden); return h > c.late; }
    bool on(const Game& g, int kind) const { if (g.ender >= 0) return c.kinds & 8; return (c.kinds >> kind & 1) && !quiet(g); }
    void firsts(const Game& g, int v, std::vector<Opt>& o) { int s[CARDS + 2]; double e[CARDS + 2]; int n = guide.optionsE(g, v, s, e), last = g.mine().hidden == 1 && g.ender < 0 ? __builtin_ctz(g.mine().see.showing(HIDDEN)) : -1;
        for (int k = 0; k < n; k++) if ((k < c.most && e[k] <= e[0] + c.gap) || s[k] == last) o.push_back({s[k], e[k]}); }
    void seconds(const Game& g, int v, int from, std::vector<Opt>& o) { int s[CARDS + 2]; double e[CARDS + 2]; int n = guide.secondsE(g, v, from, s, e), last = g.mine().hidden == 1 && g.ender < 0 ? __builtin_ctz(g.mine().see.showing(HIDDEN)) : -1;
        for (int k = 0; k < n; k++) if ((k < c.most && e[k] <= e[0] + c.gap) || s[k] == last || s[k] == -1) o.push_back({s[k], e[k]}); }
    int take(const Game& g) override {
        if (!on(g, 0)) return outer ? outer->take(g) : guide.take(g); int usual = guide.take(g);
        std::vector<Opt> o; o.push_back({DRAW, 0}); firsts(g, g.top(), o); if ((int)o.size() > c.most) { /* keep the going-out slot */ }
        int x = pick(g, 0, g.top(), 0, o, usual < 0 ? DRAW : usual); return x == DRAW ? -1 : x;
    }
    int place(const Game& g, int v) override {
        if (!on(g, 1)) return outer ? outer->place(g, v) : guide.place(g, v); int usual = guide.place(g, v);
        std::vector<Opt> o; o.push_back({-1, 0}); firsts(g, v, o); return pick(g, 1, v, 0, o, usual);
    }
    int second(const Game& g, int v, int from) override {
        if (!on(g, 2)) return outer ? outer->second(g, v, from) : guide.second(g, v, from); int usual = guide.second(g, v, from);
        std::vector<Opt> o; seconds(g, v, from, o);
        return pick(g, 2, v, from, o, usual);
    }
    bool downFirst(const Game& g, const View& a, const View& b) override { return outer && !on(g, 0) ? outer->downFirst(g, a, b) : guide.downFirst(g, a, b); }
};
