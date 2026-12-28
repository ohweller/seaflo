// simple.h - a player that follows a short list of if-then rules, with no point counting. The switches turn
// single rules on and off so each one can be tested.
#pragma once
#include "planner.h"
static_assert(SET == 3 && SWAPS == 2 && PASS && !FLIPS_ON_DISCARD, "the if-then rules only know sets of three, two swaps and passing");

struct SimpleRules {
    int early = 6;          // "early" while more than this many cards are hidden
    int takeLow = 1;        // take any discard this low
    bool pairsEarly = true, pairsLate = true, right = true, chain = true;
    int blind = 12;         // early: the second card may cover another hidden card if it is this low
    int lateCover = 12, lateBlind = 3; // later: highest card worth covering a hidden one with; and for the second card
    int outAt = 15, outLead = 3; bool dump = true, coverFirstLate = true, putBack = true;
    int relay = 1;          // 1: put your card on a face-up one that finishes a set elsewhere; 2: or on a loose one that makes a pair elsewhere
    bool neighbor = true;
    int finish = 2;         // when allowed to go out: 0 only with a card of 4 or lower, 1 with any card, 2 also with the second card
};
class Simple : public Player {
    SimpleRules r;
    static bool room(const View& s, const Near::Pair& e) { return (e.need1 >= 0 && s[e.need1] != EMPTY) || (e.need2 >= 0 && s[e.need2] != EMPTY); }
    static bool makesSet(const View& s, int i, int v) { for (int k = 0; k < LINES.count[i]; k++) { bool all = true; for (int q : LINES.slot[LINES.through[i][k]]) all &= q == i || s[q] == v; if (all) return true; } return false; }
    static bool makesPair(const View& s, int i, int v) { for (int k = 0; k < NEAR.n[i]; k++) if (s[NEAR.p[i][k].other] == v && room(s, NEAR.p[i][k])) return true; return false; }
    static bool inPair(const View& s, int i) { return s[i] < HIDDEN && s[i] > 0 && makesPair(s, i, s[i]); }
    bool ahead(const Game& g, double mine) const { // may I go out?
        double rival = 1e9; for (int p = 0; p < g.players; p++) if (p != g.turn) { int high = 0; for (int8_t v : g.board[p].see.v) if (v < HIDDEN) high = std::max(high, (int)v); rival = std::min(rival, g.board[p].points + 5. * g.board[p].hidden - (r.dump ? high : 0)); }
        return mine <= r.outAt && (mine <= 0 || mine < rival - r.outLead);
    }
    struct Find { int set = -1, pair = -1, pairHidden = -1, hidden = -1, high = -1; };
    Find look(const Game& g, int v, int skip) const { // best slot of each kind for card v
        const View& s = g.mine().see; Find f; int setWas = -99, pairWas = -99, top = -99; bool lastTurn = g.ender >= 0;
        for (int i = 0; i < CARDS; i++) if (i != skip && s[i] != EMPTY) {
            bool h = s[i] == HIDDEN, three = makesSet(s, i, v); int was = h ? 5 : s[i];
            if (h && g.mine().hidden == 1 && !lastTurn && !ahead(g, g.mine().points + (three ? -2 * v : v))) continue;
            if (v < 0 && three) continue; // never finish a set of negatives
            if (v > 0 && three && was > setWas) { f.set = i; setWas = was; }
            if (v > 0 && !lastTurn && s[i] != v && makesPair(s, i, v) && !inPair(s, i)) { if (h) f.pairHidden = i; else if (was > v && was > pairWas) { f.pair = i; pairWas = was; } }
            if (h) { if (f.hidden < 0 || (r.right && i / ROWS > f.hidden / ROWS)) f.hidden = i; }
            else if (s[i] > v && s[i] > top && (lastTurn || !inPair(s, i))) { f.high = i; top = s[i]; }
        }
        return f;
    }
    // a face-up card worth lifting out, because it finishes a set (or makes a pair) somewhere else
    int lift(const Game& g, int v) const {
        const View& s = g.mine().see; if (g.ender >= 0 && r.relay < 1) return -1; int at = -1, most = 0;
        for (int i = 0; i < CARDS; i++) if (s[i] > 0 && s[i] < HIDDEN && s[i] != v) {
            View w = s; w[i] = v; int x = s[i]; bool own = makesSet(s, i, v); if (own) continue;
            for (int j = 0; j < CARDS; j++) if (j != i && w[j] != EMPTY && !(w[j] == HIDDEN && g.mine().hidden == 1 && g.ender < 0)) {
                int gain = 0; if (makesSet(w, j, x)) gain = 3 * x + (w[j] == HIDDEN ? 5 : w[j]) - v;
                else if (r.relay > 1 && g.ender < 0 && !inPair(s, i) && !inPair(w, j) && w[j] != x && makesPair(w, j, x) && (w[j] == HIDDEN || w[j] > v)) gain = (w[j] == HIDDEN ? 5 : w[j]) - v + x / 2;
                if (gain > most && (makesSet(w, j, x) || gain >= 3)) { most = gain; at = i; }
            }
        }
        return at;
    }
    bool feeds(const Game& g, int v) const { const View& n = g.board[(g.turn + 1) % g.players].see; if (!r.neighbor || g.ender >= 0 || v <= 0) return false; for (int i = 0; i < CARDS; i++) if (n[i] != EMPTY && makesSet(n, i, v)) return true; return false; }
public:
    explicit Simple(const SimpleRules& x = {}) : r(x) {}
    bool early(const Game& g) const { return g.mine().hidden > r.early; }
    int take(const Game& g) override {
        int v = g.top(); Find f = look(g, v, -1); if (f.set >= 0) return f.set; if (r.relay && v <= 12) { SimpleRules q = r; q.relay = 1; int k = Simple(q).lift(g, v); if (k >= 0) return k; }
        if (g.ender >= 0) return v <= 2 ? place(g, v) : -1;
        if (v <= r.takeLow) return place(g, v);
        if (early(g)) return r.pairsEarly ? f.pairHidden >= 0 ? f.pairHidden : f.pair : -1;
        return r.pairsLate ? f.pair : -1;
    }
    int place(const Game& g, int v) override {
        Find f = look(g, v, -1); int hid = g.mine().hidden; if (f.set >= 0) return f.set; if (r.relay) { SimpleRules q = r; q.relay = 1; int k = Simple(q).lift(g, v); if (k >= 0) return k; }
        if (g.ender >= 0) return f.hidden >= 0 ? f.hidden : f.high; // last turn: uncover first, then dump your highest
        if (early(g)) { if (r.pairsEarly) { if (f.pairHidden >= 0) return f.pairHidden; if (f.pair >= 0) return f.pair; } return f.hidden; }
        if (r.finish && hid == 1 && f.hidden >= 0) return f.hidden; // allowed to go out: do it
        if (r.pairsLate && f.pair >= 0) return f.pair;
        if (r.relay > 1) { int k = lift(g, v); if (k >= 0) return k; }
        if (r.pairsLate && f.pairHidden >= 0 && hid > 1) return f.pairHidden;
        if (hid > 1 && r.coverFirstLate && v <= r.lateCover) return f.hidden;
        if (f.hidden >= 0 && hid == 1 && v <= 4) return f.hidden; // going out was approved in look()
        if (f.high >= 0) return f.high; return hid > 1 && v <= r.lateCover ? f.hidden : -1;
    }
    int second(const Game& g, int v, int from) override {
        if (!r.chain) return -1; Find f = look(g, v, from); const View& s = g.mine().see; if (f.set >= 0) return f.set; if (from >= 0 && v > 0 && makesSet(s, from, v)) return from;
        int hid = g.mine().hidden; bool e = early(g) && g.ender < 0;
        if (g.ender < 0 && hid) { if (r.pairsEarly && e && f.pairHidden >= 0) return f.pairHidden; if (f.pair >= 0 && (e ? r.pairsEarly : r.pairsLate)) return f.pair; if (!e && r.pairsLate && hid > 1 && f.pairHidden >= 0) return f.pairHidden; }
        if (r.finish > 1 && !e && g.ender < 0 && hid == 1 && f.hidden >= 0) return f.hidden; // go out with the second card
        bool back = r.putBack && from >= 0 && v < s[from] && !(g.ender < 0 && inPair(s, from));
        if (e && f.hidden >= 0 && v <= r.blind) return f.hidden;
        if (f.high >= 0 && !(back && s[from] >= s[f.high])) return f.high;
        if (back) return from;
        if (!e && g.ender < 0 && hid > 1 && v <= r.lateBlind) return f.hidden;
        if (feeds(g, v) && from >= 0 && s[from] < HIDDEN && v - s[from] <= 3 && !feeds(g, s[from])) return from; // keep a card the next player needs
        return -1;
    }
    bool downFirst(const Game&, const View& a, const View& b) override { auto n = [](const View& w) { int c = 0; for (int i = 0; i < CARDS; i++) c += inPair(w, i); return c; }; return n(b) > n(a); }
};
// People: they all take obvious sets and make good second swaps, but differ in how bold they are.
inline SimpleRules person(int kind) { SimpleRules p; p.right = false; p.dump = false; p.relay = 0; p.neighbor = false; p.finish = 1; p.outLead = 0;
    if (kind == 0) { p.early = 0; p.takeLow = 4; p.blind = -3; p.lateCover = 5; p.lateBlind = -3; }         // careful: low cards first
    else if (kind == 1) { p.early = 6; p.takeLow = 3; p.blind = 3; p.lateCover = 7; p.lateBlind = 1; }       // typical
    else { p.early = 12; p.takeLow = 2; p.blind = 6; p.lateCover = 12; p.outAt = 40; }                       // bold: uncovers fast, goes out early
    return p; }
