// Wuthering Tools+: the Teams header's DPS names its basis ("avg") once. Ryan's one-line text for a length read from
// frame data ends in a bracket of its own ("86,309 DPS (frame data)", "… DPS（フレームデータ）"), so a second bracket after
// it read "(frame data) (avg)". The basis joins the bracket that is there, in that language's own bracket style.
export function withDpsBasis(text: string, basis: string): string {
  const close = /[)）]$/.exec(text.trimEnd())?.[0];
  if (!close) return `${text} (${basis})`;
  return `${text.trimEnd().slice(0, -1)}${close === "）" ? "、" : ", "}${basis}${close}`;
}
