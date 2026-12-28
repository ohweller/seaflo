# Skyjo, house rules

Play against bots or with friends in the browser. Works offline once opened (bots only).

- `index.html`: the game. **Play with friends** opens a room with a 4-letter code.
- `coach.html`: practice, with feedback on wrong moves.
- `src/`: the readable source. The pages at the top are built from it.

One player's device hosts each room and connects directly to the others through [PeerJS](https://peerjs.com) (MIT). An unofficial fan project, not connected to the makers of Skyjo.
