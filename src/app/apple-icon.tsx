import { draw, Logo } from "./r/picture";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The logo on a phone's home screen. The phone rounds the corners itself. */
export default function Icon() {
  return draw(<div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: "#dfe6ea" }}><Logo size={148} /></div>, size);
}
