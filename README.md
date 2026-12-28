# SeaFlo

A card game of swapping, matching and sliding. Lowest score wins. Play in the browser against bots or with friends.

- `index.html`: the game. **Play with friends** opens a room with a 4-letter code for up to 8 players.
- `coach.html`: learn the game, learn to win, and play with tips.
- `src/`: the readable source. The pages at the top are built from it.

One player's device runs each room and connects to the others through [PeerJS](https://peerjs.com) (MIT). Works offline against bots once opened.
