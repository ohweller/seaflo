// league.h - strategies.txt, tables of mixed opponents, and the measurements everything else is built on.
#pragma once
#include "planner.h"
#include <atomic>
#include <fstream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <thread>
#include <vector>

struct Entry { std::string name; Params p; std::map<std::string, std::pair<double, double>> limits; }; // limits keep a style true to itself in training
using League = std::vector<Entry>;

inline const Field& field(const std::string& n) { for (auto& f : FIELDS) if (n == f.name) return f; throw std::runtime_error("unknown number: " + n); }
inline std::string num(double v) { std::ostringstream o; o << std::round(v * 1000) / 1000; return o.str(); }

// One strategy per line:  Name | number=value ... | number=low..high ...     (# starts a comment; anything left out is the default)
inline League loadLeague(const std::string& path) {
    std::ifstream in(path); if (!in) throw std::runtime_error("cannot open " + path);
    League all; std::string line;
    while (std::getline(in, line)) {
        if (line.empty() || line[0] == '#') continue;
        std::istringstream s(line); std::string name, values, limits, w; std::getline(s, name, '|'); std::getline(s, values, '|'); std::getline(s, limits);
        name.erase(name.find_last_not_of(" \t") + 1); Entry e{name, {}, {}};
        auto key = [&](const std::string& t) { size_t q = t.find('='); if (q == std::string::npos) throw std::runtime_error("expected number=value, got: " + t); return q; };
        for (std::istringstream v(values); v >> w;) { size_t q = key(w); e.p.*field(w.substr(0, q)).at = std::stod(w.substr(q + 1)); }
        for (std::istringstream v(limits); v >> w;) { size_t q = key(w), d = w.find("..", q); double lo = std::stod(w.substr(q + 1)), hi = d == std::string::npos ? lo : std::stod(w.substr(d + 2)); field(w.substr(0, q)); e.limits[w.substr(0, q)] = {lo, hi}; }
        all.push_back(e);
    }
    return all;
}
inline void saveLeague(const std::string& path, const League& all) {
    std::ofstream o(path); o << "# Name | number=value ... | training limits: number=low..high ...   (meanings are in src/planner.h)\n";
    for (auto& e : all) {
        o << e.name << " |"; for (auto& f : FIELDS) if (e.p.*f.at != f.def) o << ' ' << f.name << '=' << num(e.p.*f.at);
        if (!e.limits.empty()) { o << " |"; for (auto& [k, v] : e.limits) { o << ' ' << k << '=' << num(v.first); if (v.first != v.second) o << ".." << num(v.second); } }
        o << '\n';
    }
}
inline Entry& find(League& all, const std::string& n) { for (auto& e : all) if (e.name == n) return e; throw std::runtime_error("no strategy named: " + n); }

template <class F> void parallel(int n, F f) {
    std::atomic<int> next{0}; auto work = [&] { for (int i; (i = next++) < n;) f(i); };
    std::vector<std::thread> t; for (unsigned k = 1; k < std::max(1u, std::thread::hardware_concurrency()); k++) t.emplace_back(work);
    work(); for (auto& x : t) x.join();
}

struct Result { // of one strategy ("me") against random tables drawn from the league
    double me = 0, others = 0, best = 0, out = 0, doubled = 0, turns = 0; long n = 0; // sums over rounds
    double lead() const { return (others - me) / n; }                               // average points better than the table
};
// The same seed gives every strategy the same deals and opponents, so comparisons are paired.
struct Table {
    std::vector<Planner> bench; int players, size; // bench[(seat) * size + strategy]
    Table(const League& l, int n) : players(n), size(l.size()) { for (int s = 0; s < n - 1; s++) for (auto& e : l) bench.emplace_back(e.p); }
    void seat(Player** at, Player& me, int mySeat, Rng& r) { for (int p = 0, q = 0; p < players; p++) at[p] = p == mySeat ? &me : &bench[q++ * size + r.below(size)]; }
};
inline void playRound(Game& g, Player** at, Rng& r) { while (!g.over) playTurn(g, *at[g.turn], r); }

inline Result rounds(const Params& me, const League& l, int players, int n, uint64_t seed, double misjudge = 0) {
    Planner hero(me, misjudge); Table t(l, players); Result o; Game g; Player* at[MAX_PLAYERS];
    for (int i = 0; i < n; i++) {
        int deal = i / players, m = i % players; Rng r(seed + deal), pick(seed * 3 + deal + (1ull << 41)); t.seat(at, hero, m, pick);
        g.deal(players, deal % players, r); playRound(g, at, r); double sum = 0; int low = 9999;
        for (int p = 0; p < players; p++) if (p != m) { sum += g.score[p]; low = std::min(low, g.score[p]); }
        o.me += g.score[m]; o.others += sum / (players - 1); o.best += g.score[m] < low; o.out += g.ender == m; o.doubled += g.score[m] != g.raw[m]; o.turns += g.turns / (double)players; o.n++;
    }
    return o;
}
// share of full games to 100 won (ties split). `each` collects every game, for paired comparisons.
inline double games(const Params& me, const League& l, int players, int n, uint64_t seed, double misjudge = 0, std::vector<double>* each = nullptr) {
    Planner hero(me, misjudge); Table t(l, players); double won = 0; Game g; Player* at[MAX_PLAYERS];
    for (int i = 0; i < n; i++) {
        int m = i % players, start = i / players % players, total[MAX_PLAYERS] = {}, high = 0; Rng r(seed + i), pick(seed * 3 + i + (1ull << 41)); t.seat(at, hero, m, pick);
        for (int k = 0; k < 60 && high < 100; k++) {
            g.deal(players, start, r); playRound(g, at, r); if (g.ender >= 0) start = g.ender;
            for (int p = 0; p < players; p++) high = std::max(high, total[p] += g.score[p]);
        }
        int low = *std::min_element(total, total + players); double w = total[m] == low ? 1. / std::count(total, total + players, low) : 0; won += w; if (each) each->push_back(w);
    }
    return won / n;
}
