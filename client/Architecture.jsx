import React from "react";
const range = (n) => Array.from({ length: n }, (_, i) => i);
function Tower({ x, y, floors, width, depth }) {
  const h = floors * 44;
  return (
    <g transform={`translate(${x},${y})`} stroke="#29554e" strokeWidth="1">
      {[-1, 1].map((side) => {
        const w = side === 1 ? width : depth;
        return (
          <g key={side} transform={`matrix(${side} .32 0 1 0 0)`}>
            <rect
              width={w}
              height={h}
              fill={side === 1 ? "#faf7eb" : "#a2bcb1"}
            />
            {range(floors).map((i) => (
              <g key={i} transform={`translate(0,${i * 44})`}>
                <rect
                  x="5"
                  y="8"
                  width={w - 10}
                  height="35"
                  fill={side === 1 ? "#abc7be" : "#568078"}
                />
                {range(Math.floor(w / 18)).map((j) => (
                  <path key={j} d={`M${10 + j * 18} 8v35`} />
                ))}
                <path d={`M5 8h${w - 10}v6H5z`} fill="#274c46" opacity=".45" />
                <rect
                  y="28"
                  height="15"
                  width={w}
                  fill="#dbe5db"
                  fillOpacity=".65"
                />
                {range(Math.floor(w / 7)).map((j) => (
                  <path key={j} d={`M${4 + j * 7} 28v15`} strokeWidth=".6" />
                ))}
                <rect
                  y="0"
                  height="7"
                  width={w}
                  fill={side === 1 ? "#fffaec" : "#bdd0c5"}
                />
              </g>
            ))}
            <rect
              x={w * 0.64}
              width={w * 0.23}
              height={h}
              fill={side === 1 ? "#dc976c" : "#bc7753"}
            />
            {range(6).map((i) => (
              <path
                key={i}
                d={`M${w * (0.65 + i * 0.04)} 0v${h}`}
                strokeWidth=".7"
              />
            ))}
          </g>
        );
      })}
    </g>
  );
}
export function Architecture() {
  return (
    <svg viewBox="0 0 640 580" aria-hidden="true" width="100%">
      <circle cx="442" cy="182" r="112" fill="#efac79" />
      <g stroke="#467a70" opacity=".45" strokeWidth=".8">
        <path d="M0 270L640 65M0 350L640 145M0 20L640 225M0 90L640 295M236 0V580M398 30V580M98 117V580M18 312H640" />
        {[88, 102, 116, 245, 259].map((y) => (
          <path key={y} d={`M${y + 218} ${y}h145`} />
        ))}
      </g>
      <Tower x={530} y={281} width={156} depth={132} floors={8} />
      <Tower x={98} y={223} width={174} depth={128} floors={9} />
      <Tower x={236} y={75} width={162} depth={114} floors={12} />
      <Tower x={398} y={303} width={178} depth={88} floors={7} />
      <Tower x={180} y={418} width={155} depth={190} floors={4} />
      {[8, 57, 105, 472, 545, 618].map((x, i) => (
        <g
          key={x}
          transform={`translate(${x},${[445, 500, 531, 540, 497, 441][i]})`}
        >
          <path
            d="M-34 53Q-59 30 -40 6Q-39 -28 -22 -33Q-4 -78 19 -37Q38 -27 38 10Q64 49 23 62L0 72Z"
            fill={i % 2 ? "#38655a" : "#608876"}
            stroke="#214e45"
          />
          <path
            d="M0 150V-28M0 20L-20 -6M0 44L25 9M0 68L-31 29"
            fill="none"
            stroke="#aec7ae"
          />
        </g>
      ))}
    </svg>
  );
}
