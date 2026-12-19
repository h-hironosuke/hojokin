/** 相談窓口の案内役。自作のイラスト（実在の人物ではない）。 */
export function Avatar({ size = 44 }: { size?: number }) {
  return (
    <svg className="avatar-img" width={size} height={size} viewBox="0 0 96 96" role="img" aria-label="案内スタッフ">
      <defs>
        <clipPath id="av-clip">
          <circle cx="48" cy="48" r="48" />
        </clipPath>
      </defs>
      <g clipPath="url(#av-clip)">
        <rect width="96" height="96" fill="#ffe3d3" />
        {/* 後ろ髪 */}
        <path d="M17 52c0-22 13-36 31-36s31 14 31 36v34H17z" fill="#4a2f27" />
        {/* 首と肩 */}
        <path d="M41 62h14v12H41z" fill="#f6c9ae" />
        <path d="M14 96c2-15 15-23 34-23s32 8 34 23z" fill="#0b2545" />
        <path d="M40 73l8 10 8-10-8-3z" fill="#fff" />
        {/* 顔 */}
        <path d="M27 44c0-14 9-22 21-22s21 8 21 22c0 14-9 25-21 25S27 58 27 44z" fill="#fbdcc6" />
        {/* 前髪 */}
        <path d="M25 46c-2-18 8-29 23-29 16 0 26 11 23 29-3-9-9-15-17-17-7 6-17 9-25 9-2 2-3 5-4 8z" fill="#5a3a30" />
        {/* 眉・目 */}
        <path d="M33 42q5-3 9 0M54 42q4-3 9 0" stroke="#5a3a30" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="38" cy="48" rx="3.4" ry="4.2" fill="#3a2520" />
        <ellipse cx="58" cy="48" rx="3.4" ry="4.2" fill="#3a2520" />
        <circle cx="39.3" cy="46.4" r="1.3" fill="#fff" />
        <circle cx="59.3" cy="46.4" r="1.3" fill="#fff" />
        {/* ほお・口 */}
        <ellipse cx="33" cy="55" rx="4.5" ry="2.8" fill="#f7a8a0" opacity=".6" />
        <ellipse cx="63" cy="55" rx="4.5" ry="2.8" fill="#f7a8a0" opacity=".6" />
        <path d="M42 58q6 5 12 0" stroke="#c9584f" strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
