export default function LoginResidence() {
  return (
    <svg
      className="login-residence"
      aria-hidden="true"
      viewBox="0 0 460 286"
      fill="none"
    >
      <defs>
        <linearGradient id="facade" x2="0" y2="1">
          <stop stopColor="#bcdfff" />
          <stop offset="1" stopColor="#528dd3" />
        </linearGradient>
        <linearGradient id="glass" x2="0" y2="1">
          <stop stopColor="#193971" />
          <stop offset="1" stopColor="#3c73c2" />
        </linearGradient>
        <g id="balcony">
          <rect width="59" height="36" fill="url(#glass)" />
          <path d="M30 0v36M0 16h59" stroke="#80afe8" strokeWidth="2" />
          <path
            d="M-5 21h69v17H-5z"
            fill="#72b5ff"
            fillOpacity=".45"
            stroke="#cae8ff"
          />
          <path d="M-7 39h73" stroke="#e6f4ff" strokeWidth="4" />
        </g>
      </defs>
      <circle cx="373" cy="55" r="53" fill="#d8efff" opacity=".07" />
      <circle cx="373" cy="55" r="31" fill="#deefff" />
      <path
        d="M0 163h38v-35h31v56h34v-32h232v-23h44v34h33v-54h25v20h23v157H0z"
        fill="#3776c9"
      />
      <path
        d="M0 209h22v-44h27v22h32v-74h25v78h269v-15h43v24h42v86H0z"
        fill="#2356a3"
      />
      <path d="M106 286V62h150v224z" fill="url(#facade)" />
      <path d="M256 62l54 23v201h-54z" fill="#245099" />
      <path d="M124 62V43h100v19" fill="#659cde" />
      <path d="M99 62h162" stroke="#e2f4ff" strokeWidth="7" />
      <path d="M188 75h53v211h-53z" fill="#255398" />
      <path d="M266 286V119h99v167" fill="url(#facade)" />
      <path d="M365 119l38 19v148h-38z" fill="#153b7f" />
      <path d="M261 118h108" stroke="#d9efff" strokeWidth="6" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={"translate(0 " + (79 + i * 51) + ")"}>
          <use href="#balcony" x="118" />
          <rect
            x="201"
            width="26"
            height="33"
            fill={i % 2 ? "#ffdc99" : "#7eb8f5"}
          />
          <path d="M214 0v33" stroke="#234e93" strokeWidth="2" />
          {i > 0 && <use href="#balcony" x="286" />}
        </g>
      ))}
      <path
        d="M0 224Q22 181 48 222Q82 148 99 235Q124 215 134 270H0M460 205Q428 176 410 230Q380 188 352 245Q329 224 302 270H460"
        fill="#103777"
      />
      <path
        d="M0 251Q72 223 158 271H313Q406 221 460 244V286H0"
        fill="#09275b"
      />
      <path d="M191 271h46l27 15H165" fill="#497bc2" />
    </svg>
  );
}
