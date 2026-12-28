// trace.h - one two-player round as JSON lines for viz/build.py: a header, then every step with both boards.
//
// Steps:  deal, start, take, draw, swap1, swap2, putback, pass, discard, last, reveal, score, and for each removed set
//         set   - the cards go (slots "at", "row" 1 or 0), leaving holes
//         flip  - with FLIPS_ON_DISCARD: the drawn card is discarded and slot s, value v, is turned up
//         slide - one per direction that moves anything ("dir" left or down); "m" lists [from slot, to slot]
// Slots count down the columns (see at() in rules.h). In a board, 20 is a hidden card and 30 is an empty place.
#pragma once
#include "league.h"
#include <cstdio>
#include <string>
#include <utility>

namespace trace {
using std::string;
using Moves = std::vector<std::pair<int, int>>;

// Slides a board one way. Returns only the cards that moved.
inline Moves slide(Board& b, bool down) {
    Moves m; Board was = b; int lines = down ? COLS : ROWS, length = down ? ROWS : COLS;
    for (int k = 0; k < lines; k++) {
        auto slot = [&](int i) { return down ? at(ROWS - 1 - i, k) : at(k, i); }; // i counts away from the wall
        int to = 0;
        for (int i = 0; i < length; i++) if (was.see[slot(i)] != EMPTY) {
            int a = slot(i), z = slot(to++); if (a == z) continue;
            b.see[z] = was.see[a]; b.card[z] = was.card[a]; b.see[a] = EMPTY; m.push_back({a, z});
        }
    }
    return m;
}
inline bool same(const Board& a, const Board& b) {
    for (int i = 0; i < CARDS; i++) if (a.see[i] != b.see[i] || (a.see[i] != EMPTY && a.card[i] != b.card[i])) return false;
    return a.hidden == b.hidden && a.points == b.points;
}
inline string pair(const int* x) { return "[" + std::to_string(x[0]) + "," + std::to_string(x[1]) + "]"; }

struct Round {
    static constexpr int NONE = 99;
    bool steps; uint64_t seed; Rng r; Game g;
    Board shown[2];                                            // the boards as of the last step written
    int turnNo = 1, who = 0, hand = NONE;
    int two[2] = {}, pass[2] = {}, back[2] = {}, turns[2] = {};
    int both[2] = {}, chain[2] = {}, late[2] = {};             // sets that slid both ways; sets made by a slide; sets after the round ended
    string js;

    Round(const Params& a, const Params& b, uint64_t s, bool wantSteps) : steps(wantSteps), seed(s), r(s) {
        Planner A(a), B(b); Player* seat[] = {&A, &B};
        g.deal(2, seed & 1, r); who = g.turn; sync(); emit("deal");
        while (!g.over) {
            who = g.turn; hand = NONE; turns[who]++; emit("start");
            bool open = g.ender < 0, linked = false; int deckBefore = g.deckN;
            playTurn(g, *seat[who], r, [&](const char* ev, int v, int slot = -1, int out = 0, bool flag = false) {
                string e = ev;
                if (e == "set") { set(v, slot, out, linked); linked = true; return; }
                linked = false; bool swap = e == "swap1" || e == "swap2" || e == "putback";
                two[who] += e == "swap2"; back[who] += e == "putback"; pass[who] += e == "pass";
                hand = e == "take" || e == "draw" ? v : swap ? out : NONE;
                if (e == "reveal") { who = v; sync(); emit(ev); return; }
                sync(); string more; if (e == "draw" && !deckBefore) more = ",\"re\":1"; // the deck was reshuffled
                if (e == "pass") g.pile[g.pileN++] = v;        // the engine lays it down just after logging
                emit(ev, v, slot, swap ? out : NONE, flag, more);
                if (e == "pass") g.pileN--;
            });
            hand = NONE; if (open && g.ender >= 0 && !g.over) emit("last");
            turnNo++;
        }
        turnNo--; who = std::max(0, g.ender); check(); emit("score");
    }
    void print() const {
        printf("{\"seed\":%llu,\"fin\":%s,\"raw\":%s,\"ender\":%d,\"sets\":%s,\"both\":%s,\"chain\":%s,\"late\":%s,\"two\":%s,\"pass\":%s,\"putback\":%s,\"turns\":%s%s%s%s}\n",
               (unsigned long long)seed, pair(g.score).c_str(), pair(g.raw).c_str(), g.ender, pair(g.sets).c_str(), pair(both).c_str(), pair(chain).c_str(), pair(late).c_str(),
               pair(two).c_str(), pair(pass).c_str(), pair(back).c_str(), pair(turns).c_str(), steps ? ",\"events\":[\n" : "", js.c_str(), steps ? "]" : "");
    }

private:
    void sync() { for (int p = 0; p < 2; p++) shown[p] = g.board[p]; }
    void check() const { for (int p = 0; p < 2; p++) if (!same(shown[p], g.board[p])) throw std::runtime_error("trace differs from the engine, seed " + std::to_string(seed)); }

    // The engine reports a set after the slide, so the steps in between are rebuilt here from the last board shown.
    void set(int v, int line, bool downFirst, bool linked) {
        Board& b = shown[who]; const int* s = LINES.slot[line]; string at = ",\"at\":[";
        for (int k = 0; k < SET; k++) { b.see[s[k]] = EMPTY; at += (k ? "," : "") + std::to_string(s[k]); }
        b.points -= SET * v; late[who] += g.over; chain[who] += linked;
        emit("set", v, -1, NONE, false, at + "],\"row\":" + (s[1] - s[0] == ROWS ? "1" : "0") + (linked ? ",\"link\":1" : ""));
        int moved = 0;
        auto columns = [&] { // WHOLE_COLUMN without a slide: the columns to the right close up
            Moves m; if (WHOLE_COLUMN && s[1] - s[0] == 1) for (int i = s[0] + ROWS; i < CARDS; i++) if (b.see[i] != EMPTY) { m.push_back({i, i - ROWS}); b.see[i - ROWS] = b.see[i]; b.card[i - ROWS] = b.card[i]; b.see[i] = EMPTY; }
            return m;
        };
        for (bool down : {downFirst, !downFirst}) {
            if (!SLIDE && down) continue;
            Moves m = SLIDE ? slide(b, down) : columns(); if (m.empty()) continue;
            string list; for (auto [a, z] : m) list += (list.empty() ? "[" : ",[") + std::to_string(a) + "," + std::to_string(z) + "]";
            moved++; emit("slide", v, -1, NONE, false, string(",\"dir\":\"") + (down ? "down" : "left") + "\",\"m\":[" + list + "]");
        }
        both[who] += moved == 2; check();
    }
    void emit(const char* ev, int v = NONE, int slot = -1, int out = NONE, bool flag = false, const string& more = "") {
        if (!steps) return;
        auto put = [&](const char* k, int x) { js += string(",\"") + k + "\":" + std::to_string(x); };
        js += string(js.empty() ? "" : ",\n") + "{\"t\":\"" + ev + "\",\"p\":" + std::to_string(who); put("n", turnNo);
        if (slot >= 0) put("s", slot);
        if (v != NONE) put("v", v);
        if (out != NONE) put("o", out);
        if (hand != NONE) put("h", hand);
        if (flag) put("wh", 1);
        if (g.pileN) put("d", g.top());
        put("dn", g.pileN); put("k", g.deckN); js += more + ",\"b\":[";
        for (int p = 0; p < 2; p++) { js += p ? ",[" : "["; for (int i = 0; i < CARDS; i++) js += (i ? "," : "") + std::to_string(shown[p].see[i]); js += "]"; }
        int pt[] = {shown[0].points, shown[1].points}, hd[] = {shown[0].hidden, shown[1].hidden};
        js += "],\"pt\":" + pair(pt) + ",\"hd\":" + pair(hd) + "}";
    }
};
} // namespace trace
