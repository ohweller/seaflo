// search.h - a much slower player that measures how much better play could get. For each promising move it
// shuffles every card it cannot see, plays the round out many times with the planner in all seats, and picks
// the move with the best average result. Not something a person could do at a table.
#pragma once
#include "planner.h"
#include <vector>

class Searcher : public Player {
    Planner base; std::vector<Planner> seat; int tries, ahead; Rng r; std::vector<std::string>* notes;
    void imagine(Game& g) { // deal the unseen cards again
        int8_t* un[DECK]; int n = 0;
        for (int p = 0; p < g.players; p++) for (int i = 0; i < CARDS; i++) if (g.board[p].see[i] == HIDDEN) un[n++] = &g.board[p].card[i];
        for (int p = 0; p < g.players; p++) for (int i = 0; i < g.sn[p]; i++) un[n++] = &g.st[p][i];
        while (n > 1) { int k = r.below(n--); std::swap(*un[k], *un[n]); }
    }
    static constexpr int DRAW = -99; // instead of taking the discard
    // average gain of each option over the planner's own choice (option 0), on the same imagined futures
    struct Option { int slot; double gain, error; };
    double playOut(const Game& now, int card, int slot, bool fromPile) {
        Game g = now; int me = g.turn; imagine(g);
        if (slot == DRAW) { int c = g.draw(r); finishTurn(g, seat[me], c, seat[me].place(g, c)); }
        else { if (fromPile) g.pileN--; finishTurn(g, seat[me], card, slot); }
        for (int k = 0; !g.over && k < ahead * g.players - 1; k++) playTurn(g, seat[g.turn], r);
        if (!g.over) for (int p = 0; p < g.players; p++) g.score[p] = g.board[p].points + (int)std::lround(MEAN * g.board[p].hidden); // stop early: count what shows, 5 for each hidden card
        double o = 0; for (int p = 0; p < g.players; p++) if (p != me) o += g.score[p];
        return o / (g.players - 1) - g.score[me];
    }
    int choose(const Game& g, int card, bool fromPile) {
        int s[CARDS + 2], n = base.options(g, card, s, 3), none = fromPile ? DRAW : PASS ? -1 : flipping(base.flipSlot(g, card)), usual = fromPile ? base.take(g) : base.place(g, card);
        if (fromPile && usual < 0) usual = DRAW;
        std::vector<Option> o{{usual, 0, 0}}; if (none != usual && (fromPile || PASS || FLIPS_ON_DISCARD)) o.push_back({none, 0, 0});
        if (FLIPS_ON_DISCARD && PASS && !fromPile) if (int f = flipping(base.flipSlot(g, card)); f != usual) o.push_back({f, 0, 0});
        for (int k = 0; k < n; k++) if (s[k] != usual) o.push_back({s[k], 0, 0});
        uint64_t seed = r.next();
        for (int k = 0; k < tries; k++) {
            double first = 0;
            for (size_t i = 0; i < o.size(); i++) { r = Rng(seed + k); double v = playOut(g, card, o[i].slot, fromPile); if (!i) first = v; else { v -= first; o[i].gain += v; o[i].error += v * v; } }
        }
        r = Rng(seed ^ 0x5bd1e995); int best = 0;
        for (size_t i = 1; i < o.size(); i++) {
            o[i].gain /= tries; o[i].error = tries < 2 ? 1e9 : std::sqrt(std::max(0., o[i].error / tries - o[i].gain * o[i].gain) / (tries - 1));
            if (o[i].gain > 2 * o[i].error && o[i].gain > o[best].gain) best = i; // overrule the planner only when it is clear
        }
        if (best && notes) note(g, card, fromPile, usual, o[best]);
        return o[best].slot == DRAW ? -1 : o[best].slot;
    }
    void note(const Game& g, int card, bool fromPile, int usual, const Option& b) {
        auto say = [&](int s) { std::string how = "put on row "; if (s != DRAW && s < -1) { how = "discard it and turn up row "; s = flipping(s); } return s < 0 ? std::string(s == DRAW ? "draw from deck" : "pass") : how + std::to_string(s % ROWS + 1) + " col " + std::to_string(s / ROWS + 1); };
        std::string t = std::string(fromPile ? "TOP DISCARD " : "DREW ") + std::to_string(card) + " | rules say: " + say(usual) + " | better: " + say(b.slot) + " | gain " + std::to_string(b.gain).substr(0, 4) + " +- " + std::to_string(b.error).substr(0, 4);
        for (int k = 0; k < g.players; k++) { int p = (g.turn + k) % g.players; const Board& q = g.board[p]; t += "\n" + std::string(k ? k == 1 ? "next player" : "other player" : "me") + ": " + std::to_string(q.hidden) + " hidden, " + std::to_string(q.points) + " showing"; for (int row = 0; row < ROWS; row++) { t += "\n "; for (int c = 0; c < COLS; c++) { int v = q.see[at(row, c)]; std::string x = v == HIDDEN ? "?" : v == EMPTY ? "." : std::to_string(v); t += std::string(4 - x.size(), ' ') + x; } } }
        notes->push_back(t);
    }
public:
    Searcher(const Params& p, int n, std::vector<std::string>* log = nullptr, int turnsAhead = 1000, uint64_t seed = 99) : base(p), seat(MAX_PLAYERS, Planner(p)), tries(n), ahead(turnsAhead), r(seed), notes(log) {} // turnsAhead: how far each future is played (1000 = to the end of the round); log: moves where it overrules the planner
    int take(const Game& g) override { return choose(g, g.top(), true); }
    int place(const Game& g, int v) override { return choose(g, v, false); }
    int second(const Game& g, int v, int from) override { return base.second(g, v, from); }
    bool downFirst(const Game& g, const View& a, const View& b) override { return base.downFirst(g, a, b); }
};
