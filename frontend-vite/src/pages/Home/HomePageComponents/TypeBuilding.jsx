// Drawings for BrowseByType: one building per property type, all on the same
// ground line (y = 180). Colours are classes, set in BrowseByType.css:
// tb-wall (pale), tb-side (mid), tb-solid (strong), tb-glass (white).

const Windows = ({ xs, ys, w, h }) =>
  ys.flatMap((y) =>
    xs.map((x) => <rect key={`${x}-${y}`} className="tb-glass" x={x} y={y} width={w} height={h} rx="1.5" />)
  );

const DRAWINGS = {
  "Flats/Apartments": (
    <>
      <rect className="tb-side" x="96" y="56" width="44" height="124" />
      <Windows xs={[106, 122]} ys={[70, 92, 114, 136, 158]} w={9} h={10} />
      <rect className="tb-solid" x="48" y="4" width="24" height="12" />
      <rect className="tb-wall" x="24" y="14" width="74" height="166" />
      <Windows xs={[35, 55, 75]} ys={[28, 50, 72, 94, 116, 138]} w={12} h={12} />
      <rect className="tb-solid" x="53" y="160" width="16" height="20" />
    </>
  ),
  Villa: (
    <>
      <rect className="tb-side" x="88" y="130" width="52" height="50" />
      <rect className="tb-solid" x="84" y="124" width="60" height="7" />
      <rect className="tb-glass" x="100" y="146" width="30" height="34" rx="1.5" />
      <rect className="tb-wall" x="26" y="114" width="66" height="66" />
      <polygon className="tb-solid" points="16,118 59,78 102,118" />
      <circle className="tb-glass" cx="59" cy="104" r="6" />
      <rect className="tb-solid" x="36" y="146" width="16" height="34" />
      <rect className="tb-glass" x="62" y="134" width="20" height="18" rx="1.5" />
      <circle className="tb-side" cx="18" cy="170" r="12" />
    </>
  ),
  Plot: (
    <>
      <rect className="tb-solid" x="78" y="108" width="5" height="72" />
      <rect className="tb-wall" x="48" y="82" width="64" height="38" rx="4" />
      <rect className="tb-solid" x="58" y="93" width="44" height="4" rx="2" />
      <rect className="tb-side" x="58" y="104" width="28" height="4" rx="2" />
      <rect className="tb-side" x="14" y="152" width="132" height="5" />
      <rect className="tb-side" x="14" y="166" width="132" height="5" />
      {[14, 46, 110, 141].map((x) => (
        <rect key={x} className="tb-solid" x={x} y="144" width="5" height="36" />
      ))}
    </>
  ),
  "Shop/Showroom": (
    <>
      <rect className="tb-wall" x="20" y="100" width="120" height="80" />
      <rect className="tb-solid" x="32" y="78" width="96" height="22" rx="3" />
      <rect className="tb-glass" x="46" y="87" width="68" height="4" rx="2" />
      <rect className="tb-glass" x="30" y="136" width="62" height="32" rx="1.5" />
      <rect className="tb-solid" x="104" y="136" width="24" height="44" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          className={i % 2 ? "tb-glass" : "tb-solid"}
          d={`M${14 + i * 22} 104h22v14a11 11 0 0 1-22 0z`}
        />
      ))}
    </>
  ),
  "Office Space": (
    <>
      <rect className="tb-side" x="104" y="74" width="40" height="106" />
      <Windows xs={[112]} ys={[88, 106, 124, 142, 160]} w={24} h={7} />
      <polygon className="tb-wall" points="30,34 106,10 106,180 30,180" />
      <Windows xs={[41]} ys={[44, 62, 80, 98, 116, 134]} w={54} h={8} />
      <rect className="tb-solid" x="56" y="154" width="24" height="26" />
    </>
  ),
  "Industrial Warehouse/Godown": (
    <>
      <polygon className="tb-wall" points="10,180 10,120 80,92 150,120 150,180" />
      <polygon className="tb-solid" points="4,116 80,84 156,116 156,125 80,94 4,125" />
      <rect className="tb-glass" x="30" y="132" width="60" height="48" />
      {[140, 150, 160, 170].map((y) => (
        <rect key={y} className="tb-side" x="30" y={y} width="60" height="3" />
      ))}
      <rect className="tb-side" x="104" y="158" width="22" height="22" />
      <rect className="tb-solid" x="126" y="164" width="16" height="16" />
      <rect className="tb-solid" x="108" y="144" width="14" height="14" />
    </>
  ),
  "Industrial Building": (
    <>
      <circle className="tb-wall" cx="40" cy="34" r="9" />
      <circle className="tb-wall" cx="54" cy="22" r="12" />
      <rect className="tb-side" x="20" y="58" width="16" height="122" />
      <rect className="tb-solid" x="17" y="52" width="22" height="8" />
      <polygon className="tb-wall" points="36,180 36,122 72,98 72,122 108,98 108,122 144,98 144,180" />
      <Windows xs={[46, 78, 110]} ys={[132]} w={22} h={12} />
      <rect className="tb-solid" x="80" y="154" width="22" height="26" />
    </>
  ),
  "Commercial Land": (
    <>
      <rect className="tb-solid" x="102" y="40" width="7" height="140" />
      <polygon className="tb-side" points="105,22 146,42 30,42" />
      <rect className="tb-solid" x="22" y="40" width="126" height="6" />
      <rect className="tb-side" x="130" y="46" width="16" height="14" />
      <rect className="tb-solid" x="43" y="46" width="2" height="44" />
      <rect className="tb-wall" x="30" y="90" width="28" height="16" />
      <rect className="tb-wall" x="18" y="156" width="64" height="24" />
      {[24, 46, 68].map((x) => (
        <rect key={x} className="tb-side" x={x} y="136" width="6" height="44" />
      ))}
    </>
  ),
};

// `fallback` shows for a type that has no drawing yet.
const TypeBuilding = ({ type, fallback }) =>
  DRAWINGS[type] ? (
    <svg viewBox="0 0 160 180" aria-hidden="true">
      {DRAWINGS[type]}
    </svg>
  ) : (
    fallback
  );

export default TypeBuilding;
