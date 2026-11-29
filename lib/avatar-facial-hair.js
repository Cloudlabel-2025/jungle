export const facialHairStyles = [
  { key: "none", label: "Clean shaven", kind: "none" },
  { key: "stubble", label: "Light stubble", kind: "full", stubble: true },
  { key: "heavyStubble", label: "Heavy stubble", kind: "full", stubble: true },
  {
    key: "shortBoxed",
    label: "Short boxed beard",
    kind: "full",
    mustache: true,
  },
  { key: "beard", label: "Full beard", kind: "full", mustache: true },
  {
    key: "longBeard",
    label: "Long beard",
    kind: "full",
    mustache: true,
    long: true,
  },
  { key: "goatee", label: "Goatee", kind: "chin" },
  { key: "circleBeard", label: "Circle beard", kind: "circle", mustache: true },
  {
    key: "vanDyke",
    label: "Van Dyke",
    kind: "chin",
    mustache: true,
    pointed: true,
  },
  { key: "balbo", label: "Balbo beard", kind: "balbo", mustache: true },
  { key: "anchor", label: "Anchor beard", kind: "anchor", mustache: true },
  { key: "chinStrap", label: "Chin strap", kind: "strap" },
  { key: "soulPatch", label: "Soul patch", kind: "patch" },
  { key: "pencil", label: "Pencil moustache", kind: "none", mustache: true },
  {
    key: "moustache",
    label: "Chevron moustache",
    kind: "none",
    mustache: true,
  },
  {
    key: "handlebar",
    label: "Handlebar moustache",
    kind: "none",
    mustache: true,
  },
];

export function fittedHairTransform(a, cx = 160, cy = 128) {
  return `translate(${cx} ${cy}) scale(${a.faceWidth} ${a.faceLength}) translate(${-cx} ${-cy})`;
}

// Lower-face geometry follows the same cheek, jaw and chin anchors as the head.
export function facialHairSvg(
  a,
  {
    cx = 160,
    chinControl = 136 + 66 * a.faceLength * 1.05,
    cheek = 147,
    lip = 170,
    width = 57 * a.faceWidth,
    id = "beard",
    jawY = 170,
    faceMid = 137,
    faceTop = 128 - 66 * a.faceLength,
    mouthOpen = false,
  } = {},
) {
  const style =
    facialHairStyles.find((s) => s.key === a.facialHair) || facialHairStyles[0];
  if (style.key === "none") return "";
  const color = a.facialHairColor || a.hairColor,
    length = a.beardLength ?? 1,
    density = a.beardDensity ?? 1;
  const chin = (chinControl + jawY) / 2;
  if (style.stubble) cheek += (1 - length) * 16;
  const jaw = width * a.jaw * 0.79,
    base =
      chin +
      (style.long
        ? 22 * length
        : style.kind === "full" && !style.stubble
          ? (length - 1) * 12 + (style.key === "beard" ? 4 : 0)
          : ["chin", "circle", "anchor", "balbo"].includes(style.kind)
            ? 4 * length
            : 0);
  const left = cx - width * 0.91,
    right = cx + width * 0.91;
  const edgeY = jawY + (style.stubble ? 0 : 2);
  const outer = `M${left} ${cheek} Q${cx - width * 0.87} ${jawY + 1} ${cx - jaw} ${edgeY} Q${cx} ${2 * base - edgeY + 3} ${cx + jaw} ${edgeY} Q${cx + width * 0.87} ${jawY + 1} ${right} ${cheek}`;
  let path = "";
  if (style.kind === "full")
    path = `${outer} L${cx + width * 0.63} ${cheek + 9} Q${cx + width * 0.38} ${lip + 7} ${cx} ${lip + 14} Q${cx - width * 0.38} ${lip + 7} ${cx - width * 0.63} ${cheek + 9} Z`;
  if (style.kind === "strap")
    path = `${outer} L${cx + width * 0.79} ${cheek + 7} Q${cx + jaw * 0.93} ${lip + 15} ${cx} ${chin - 4} Q${cx - jaw * 0.93} ${lip + 15} ${cx - width * 0.79} ${cheek + 7} Z`;
  if (["chin", "circle"].includes(style.kind))
    path = `M${cx - 17 * a.mouth} ${lip + 13} Q${cx} ${lip + 20} ${cx + 17 * a.mouth} ${lip + 13} L${cx + 18} ${chin - 9} Q${cx} ${style.pointed ? base + 17 : base + 3} ${cx - 18} ${chin - 9}Z`;
  if (["balbo", "anchor"].includes(style.kind))
    path = `M${cx - jaw * 0.7} ${lip + 9} Q${cx - 20} ${lip + 22} ${cx - 7} ${lip + 17} L${cx - 5} ${lip + 10} L${cx + 5} ${lip + 10} L${cx + 7} ${lip + 17} Q${cx + 20} ${lip + 22} ${cx + jaw * 0.7} ${lip + 9} Q${cx + 30} ${base + 2} ${cx} ${base + 7} Q${cx - 30} ${base + 2} ${cx - jaw * 0.7} ${lip + 9}Z`;
  if (style.kind === "patch")
    path = `M${cx - 7} ${lip + 8} Q${cx} ${lip + 10} ${cx + 7} ${lip + 8} L${cx + 4} ${Math.min(chin - 2, lip + 12 + 3 * length)} L${cx - 3} ${Math.min(chin - 2, lip + 13 + 3 * length)}Z`;
  const opacity =
    (style.stubble ? (style.key === "stubble" ? 0.3 : 0.56) : 0.95) * density;
  const mouthGap = 19 * a.mouth;
  const connectors =
    style.kind === "circle"
      ? `<path d="M${cx - mouthGap - 2} ${lip - 6} Q${cx - 23} ${lip + 8} ${cx - 15} ${lip + 17} M${cx + mouthGap + 2} ${lip - 6} Q${cx + 23} ${lip + 8} ${cx + 15} ${lip + 17}" fill="none" stroke="${color}" stroke-width="6"/>`
      : "";
  const moustache = style.mustache
    ? `<path d="M${cx - 24 * a.mouth} ${lip - 7} Q${cx - 9} ${lip - 17} ${cx} ${lip - 11} Q${cx + 9} ${lip - 17} ${cx + 24 * a.mouth} ${lip - 7} Q${cx + 9} ${lip - 2} ${cx} ${lip - 8} Q${cx - 9} ${lip - 2} ${cx - 24 * a.mouth} ${lip - 7}Z" fill="${color}" ${style.key === "pencil" ? `transform="translate(0 ${lip * 0.52}) scale(1 .48)"` : ""}/>${style.key === "handlebar" ? `<path d="M${cx - 20} ${lip - 7} Q${cx - 39} ${lip - 1} ${cx - 35} ${lip - 17} M${cx + 20} ${lip - 7} Q${cx + 39} ${lip - 1} ${cx + 35} ${lip - 17}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/>` : ""}`
    : "";
  const face = `M${cx} ${faceTop} C${cx + width * 1.16} ${faceTop} ${cx + width * 1.1} ${faceMid} ${cx + jaw} ${jawY} Q${cx} ${chinControl} ${cx - jaw} ${jawY} C${cx - width * 1.1} ${faceMid} ${cx - width * 1.16} ${faceTop} ${cx} ${faceTop}Z`;
  return `<g data-facial-hair="${style.key}"><defs><clipPath id="${id}-face"><path d="${face}"/></clipPath><mask id="${id}-mouth"><rect x="0" y="0" width="400" height="400" fill="white"/><ellipse cx="${cx}" cy="${lip + (mouthOpen ? 7 : 3)}" rx="${mouthGap}" ry="${mouthOpen ? 10 : 7}" fill="black"/></mask></defs><g opacity="${opacity}" ${style.stubble || style.kind === "strap" ? `clip-path="url(#${id}-face)"` : ""}><path d="${path}" fill="${color}" mask="url(#${id}-mouth)"/>${connectors}<g transform="translate(${cx} ${lip - 10}) scale(${length} 1) translate(${-cx} ${10 - lip})">${moustache}</g></g></g>`;
}
