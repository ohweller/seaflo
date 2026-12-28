// colors.js - card colour themes, shared by the game and the tips page. Each lists [card, red, green, blue] stops, low to high.
const CARD_THEMES = {
  sunset: ['Blue to orange', [[-2, 24, 51, 127], [-1, 51, 80, 168], [0, 79, 124, 203], [2, 147, 184, 224], [4, 211, 226, 234], [5, 241, 234, 214], [7, 243, 207, 148], [9, 234, 154, 85], [11, 210, 87, 47], [12, 176, 58, 36]]],
  traffic: ['Green to red', [[-2, 11, 93, 59], [0, 47, 158, 90], [3, 159, 211, 122], [5, 246, 226, 122], [8, 245, 166, 74], [10, 226, 97, 59], [12, 168, 31, 36]]],
  blues: ['Light to dark blue', [[-2, 244, 250, 255], [1, 199, 226, 248], [5, 116, 180, 230], [8, 46, 124, 200], [12, 10, 38, 92]]],
  reds: ['Light to dark red', [[-2, 255, 245, 240], [1, 253, 212, 196], [5, 248, 140, 112], [8, 219, 66, 54], [12, 98, 6, 18]]],
  purples: ['Pink to purple', [[-2, 255, 238, 247], [1, 250, 200, 226], [5, 224, 126, 190], [8, 160, 72, 172], [12, 62, 20, 98]]],
  bold: ['Yellow to purple', [[-2, 253, 231, 80], [1, 160, 218, 86], [4, 60, 187, 117], [7, 33, 144, 140], [9, 50, 100, 142], [12, 68, 8, 88]]],
};
function cardColors(name) { // the style of every card, with whichever of white or black text reads better
  const stops = (CARD_THEMES[name] || CARD_THEMES.sunset)[1], out = {}, lin = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
  for (let v = -2; v <= 12; v++) { const b = stops.findIndex(a => a[0] >= v), B = stops[b], A = B[0] === v ? B : stops[b - 1], t = A === B ? 0 : (v - A[0]) / (B[0] - A[0]), c = [1, 2, 3].map(k => Math.round(A[k] + (B[k] - A[k]) * t)), l = .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]); out[v] = `background:rgb(${c});color:${1.05 / (l + .05) > (l + .05) / .062 ? '#fff' : '#1b1d22'}`; }
  return out;
}
