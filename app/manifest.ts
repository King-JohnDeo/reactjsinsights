import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PG360 Property Management",
    short_name: "PG360",
    start_url: "/",
    display: "standalone",
    theme_color: "#08664F",
    background_color: "#F4F7F6",
    icons: [192, 512].map((n) => ({
      src: "/pg" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
