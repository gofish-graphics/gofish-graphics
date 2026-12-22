// The web fonts of the landing page and the example gallery, loaded only there.
// config.mts already preconnects to fonts.googleapis.com / fonts.gstatic.com.
const GFONTS_ID = "gofish-landing-fonts";
const GFONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Architects+Daughter&family=Fraunces:ital,opsz,wght@0,9..144,400..900;1,9..144,400..700&family=Spline+Sans+Mono:wght@400;500&family=Spline+Sans:wght@400;500;600&display=swap";

export function injectLandingFonts(): void {
  if (document.getElementById(GFONTS_ID)) return;
  const sheet = document.createElement("link");
  sheet.id = GFONTS_ID;
  sheet.rel = "stylesheet";
  sheet.href = GFONTS_HREF;
  document.head.append(sheet);
}
