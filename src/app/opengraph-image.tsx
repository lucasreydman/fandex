import { draw, INK2, Name, Sheet, Strip, WIDE } from "./r/picture";

export const alt = "Fandex: how lucky a sports fan are you?";
export const size = WIDE;
export const contentType = "image/png";

// A strip of seasons, red for bad years and green for good, the way the site draws a team's history.
const TAPE = [-1.6, -0.9, -0.2, 0.4, -1.1, 0.3, 1.2, 1.9, 0.8, 1.5, 2.1, 0.6, -0.4, 0.9, 1.7, 0.2, -0.8, -1.5, 0.5, 1.3];

export default function Image() {
  return draw(
    <Sheet padding={72}>
      <Name size={44} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: "Condensed", fontWeight: 600, fontSize: 124, lineHeight: 1 }}>How lucky a fan are you?</div>
        <div style={{ fontSize: 36, color: INK2, marginTop: 20 }}>Pick your teams and see how many fans had it worse</div>
      </div>
      <Strip series={TAPE.map((z, y) => ({ y, z, champ: false }))} first={0} last={TAPE.length - 1} width={1056} height={60} />
    </Sheet>,
  );
}
