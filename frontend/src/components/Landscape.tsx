// Original alpine lake illustration. All layers scale together, with a clear sky for navigation.
export function Landscape() {
  return (
    <svg
      className="scene"
      aria-hidden="true"
      viewBox="0 0 360 342"
      preserveAspectRatio="xMidYMax slice"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#dff1eb" />
          <stop offset=".44" stopColor="#fff1cb" />
          <stop offset=".68" stopColor="#ffcc97" />
        </linearGradient>
        <linearGradient id="lake" x2=".2" y2="1">
          <stop stopColor="#afd8c4" />
          <stop offset="1" stopColor="#499e95" />
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#ffbb5e" />
          <stop offset="1" stopColor="#ffd990" />
        </linearGradient>
        <path
          id="fir"
          d="M0 0l-3 13 2-1-5 12 3-1-6 12 4-1-7 13 4-1-7 13 6-2-10 16 6-2-9 16 20-5v13h4V82l19 5-8-16 6 2-11-17 7 3-8-15 5 3-8-15 5 3-7-13 4 2-5-13 2 2Z"
        />
        <path
          id="bird"
          d="M0 0q6-1 10 4 3-7 10-8"
          stroke="#35625a"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />
      </defs>
      <path fill="url(#sky)" d="M0 0h360v342H0z" />
      <circle cx="239" cy="113" r="43" fill="url(#sun)" />
      <g fill="#fffdf1" opacity=".85">
        <path d="M0 95h155q-7-5-28-5-9-12-32-7-7-23-36-13-9 2-13 12-28-2-31 8L0 91Z" />
        <path d="M265 85h95V59q-12-6-21 8-20-4-25 10-35-1-49 8" />
        <path d="M142 121h70q-4-4-24-4-5-8-17-3-11-1-13 4Z" />
      </g>
      <use href="#bird" transform="translate(166 58) rotate(-8)" />
      <use href="#bird" transform="translate(137 43) scale(.68)" />
      <use href="#bird" transform="translate(192 36) scale(.6)" />
      <path
        fill="#a0c9b9"
        d="M0 120l26-15 30 16 36-11 47 36 23-17 14 5 19-17 35 23 18-12 12 4 49-34 51 34v91H0Z"
      />
      <path
        fill="#6faea0"
        d="M0 95l39 12 25 27 13-3 42 25 15 1 41 24 30-14 24 2 44-35 12 2 39-23 36-8v105H0Z"
      />
      <path fill="#488e80" d="M0 124q32 1 55 23t52 22l67 29H0m360-77-45 21-37 23-42 11-41 25h165" />
      <path fill="#2e7165" d="M0 145q60 12 100 39l62 18H0m360-48q-39 5-68 22l-78 26h146" />
      <path fill="url(#lake)" d="M0 196h360v146H0z" />
      <path
        fill="#ffebba"
        d="M116 196h181l-72 5 44 3-100 3 57 5-72 2 96 3-80 5 51 4-65 4 94 2-96 6 48 2-72 4 18-8-60-3 59-5-49-2 69-8-52-4 44-4-39-5 29-2Z"
      />
      <g fill="#ddf1d9">
        <path d="M78 247h89l-43 3zm127-4h65l-43 2zM84 259h143l-94 3zm78 19h100l-78 3zm46-15h80l-43 3z" />
      </g>
      <path fill="#286356" d="M0 176l63 18 12 10 46 9H0m360-22-32 5-34 17-47 9h113" />
      {Array.from({ length: 46 }, (_, i) => {
        const right = i >= 23;
        const x = right ? 360 - (i - 23) * 4 : i * 4;
        const depth = Math.abs(180 - x) / 180;
        const scale = (depth - 0.42) * (0.5 + ((i * 7) % 13) / 13);
        return (
          <use
            key={x}
            href="#fir"
            fill="#286356"
            transform={`translate(${x} ${(right ? 237 : 229) - depth * 31 - 83 * scale}) scale(${scale})`}
          />
        );
      })}
      <path fill="#194e45" d="M0 214q51 8 75 49l58 20 51 8-58 13H0m360-74-87 33-39 29 126 15Z" />
      <path fill="#a1c7a4" d="M0 267q89-8 121 10l63 14-82-8-46-9Z" />
      <path fill="#103f39" d="M0 268q87 15 156 61l132 13H0m360-95-82 30-61 34-83 31h226" />
      {[
        [0, 95, 2.15],
        [38, 151, 1.7],
        [77, 216, 1],
        [103, 236, 0.68],
        [330, 155, 1.8],
        [362, 109, 2.4],
        [285, 209, 1.1],
        [264, 246, 0.87],
        [249, 252, 0.66],
        [133, 280, 0.65],
      ].map(([x, y, s]) => (
        <use key={x} href="#fir" fill="#103f39" transform={`translate(${x} ${y}) scale(${s})`} />
      ))}
      <path fill="#082f30" d="M0 290q65-7 135 52H0m360-71q-99 1-185 71h185" />
    </svg>
  );
}
