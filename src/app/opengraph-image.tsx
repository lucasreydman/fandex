import { side } from "@/lib/side";
import { draw, INK2, Name, Sheet, Shoe, WIDE } from "./r/picture";

export const alt = "Fandex: how lucky a sports fan are you?";
export const size = WIDE;
export const contentType = "image/png";

export default function Image() {
  // A real fan's seasons, with the number left for you to find out.
  const fan = side("1990/nfl-nyj.nba-ny.mlb-nyy.nhl-nyr")!;
  return draw(
    <Sheet padding={40}>
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
        <Shoe side={fan} width={496}>
          <div style={{ fontWeight: 900, fontSize: 220, lineHeight: 0.92 }}>?</div>
        </Shoe>
        <div style={{ display: "flex", flexDirection: "column", width: 570, height: "100%", justifyContent: "space-between" }}>
          <Name size={52} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontWeight: 900, fontSize: 104, lineHeight: 0.98, letterSpacing: "-0.02em" }}>How lucky a fan are you?</div>
            <div style={{ fontSize: 36, lineHeight: 1.25, color: INK2, marginTop: 24 }}>Pick your teams and see how many fans had it worse</div>
          </div>
        </div>
      </div>
    </Sheet>,
  );
}
