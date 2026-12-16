import { memo } from 'react'
import { Letters } from './Physical'

const list = (n: number) => Array.from({ length: n }, (_, i) => i)
const rand = (i: number) => Math.abs(Math.sin(i * 76.71 + 697) * 832.43) % 1
export const Valley = memo(function Valley() {
  return (
    <>
      <svg className="valley" viewBox="0 0 1440 820" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id="night" x2="0" y2="1">
            <stop stopColor="#0b2542" />
            <stop offset=".34" stopColor="#17607a" />
            <stop offset=".64" stopColor="#79bcc2" />
            <stop offset=".77" stopColor="#ffdbad" />
          </linearGradient>
          <linearGradient id="snow" x2="0" y2="1">
            <stop stopColor="#fbffed" />
            <stop offset=".45" stopColor="#e2f2f5" />
            <stop offset="1" stopColor="#96c3dd" />
          </linearGradient>
          <radialGradient id="glow">
            <stop stopColor="#fff5a2" stopOpacity=".92" />
            <stop offset=".4" stopColor="#ffb235" stopOpacity=".34" />
            <stop offset="1" stopColor="#f6a858" stopOpacity="0" />
          </radialGradient>
          <g id="pine">
            <path fill="#522f2b" d="M-6 0v-40h12V0" />
            {[0, 1, 2].map((i) => (
              <g key={i} transform={`translate(0 ${-i * 35}) scale(${1 - i * 0.18})`}>
                <path
                  fill="#113b43"
                  d="M0-108Q-12-55-46-22Q-28-20-22-24L-26-18Q4-9 21-19L19-23L45-22Q15-57 0-108"
                />
                <path fill="#1a645e" d="M0-102L-37-33L-17-40L-17-32L6-39L8-32L31-33Z" />
                <path
                  fill="#a8cede"
                  d="M0-108Q-9-77-38-45Q-43-32-21-40Q-9-27 2-38Q11-31 24-42Q50-33 34-50Q13-69 0-108"
                />
                <path
                  fill="#f6fff9"
                  d="M0-108Q-11-79-37-47Q-41-41-18-48Q-12-37 4-46Q16-41 21-50L34-48Q12-73 0-108"
                />
              </g>
            ))}
          </g>
          <g id="cabin">
            <path fill="#763e31" d="M-62 0v-62l44-45h75v107" />
            <path fill="#a45232" d="M-62 0v-62l44-45 43 45V0" />
            <path fill="#693638" d="M38-99v-28h14v33" />
            <path stroke="#fff" strokeWidth="6" strokeLinecap="round" d="M36-126h19" />
            <path fill="#c1dceb" d="M-19-110h55l39 54H22Z" />
            <path
              fill="#fafffa"
              d="M-72-54q-7-4 2-14l45-48q4-5 16-4l48 3 40 54q2 14-7 9l-8-5-6 2-14-4-20 4-42-42-42 43q-5 6-12 2"
            />
            <path fill="#5a3031" d="M-26 0v-34h19V0" />
            {[
              [0, -30],
              [-43, -30],
              [-20, -66],
              [43, -28],
            ].map(([x, y]) => (
              <g key={x} transform={`translate(${x} ${y})`}>
                <circle r="34" fill="url(#glow)" />
                <rect x="-8" y="-11" width="16" height="22" rx="2" fill="#ffe689" />
                <path stroke="#ad5938" strokeWidth="2" d="M0-11v22M-8 0h16" />
              </g>
            ))}
            <path
              stroke="#fff"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
              opacity=".24"
              d="M45-136q-10-12 6-20t-2-24"
            />
          </g>
          <path id="star" d="M0-12Q2-1 9 0Q2 1 0 12Q-1 1-9 0Q-1-1 0-12" fill="#fff2ad" />
        </defs>
        <rect width="1440" height="820" fill="url(#night)" />
        {list(170).map((i) => (
          <circle
            key={i}
            fill="#fffce4"
            cx={rand(i) * 1440}
            cy={rand(i + 201) * 535}
            r={rand(i + 60) * 2.3 + 0.4}
            opacity={0.3 + rand(i) * 0.65}
          />
        ))}
        {list(31).map((i) => (
          <use
            key={i}
            href="#star"
            transform={`translate(${rand(i + 22) * 1440} ${70 + rand(i + 77) * 355}) scale(${rand(i) * 0.95 + 0.44})`}
          />
        ))}
        <circle cx="1194" cy="163" r="127" fill="url(#glow)" opacity=".55" />
        <path fill="#fff5c2" d="M1205 116a51 51 0 1 0 38 72a47 47 0 0 1-38-72" />
        {[
          [-25, 311],
          [170, 252],
          [380, 330],
          [700, 295],
          [912, 275],
          [1100, 345],
          [1300, 262],
          [1450, 315],
        ].map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path
              fill={i % 2 ? '#427e99' : '#508ea4'}
              d="M-285 330L-120 134L-86 116L-10 7Q0-5 12 9L67 82L81 86L280 330"
            />
            <path fill="#326885" d="M0 6L67 82L81 86L280 330H108L71 184L39 133Z" />
            <path
              fill="#abd6df"
              d="M-120 134L-86 116L-10 7Q0-5 12 9L67 82L81 86L128 144L57 110L23 67L8 103L-18 62L-56 122L-55 96Z"
            />
          </g>
        ))}
        <path fill="#77a9c6" d="M0 410Q350 515 741 480T1440 411V800H0" />
        {list(115).map((i) => (
          <path
            key={i}
            fill="#326780"
            d={`M${13 * i - 24} 570l23 ${-45 - rand(i) * 89} 24 ${45 + rand(i) * 89}Z`}
          />
        ))}
        <path fill="#b5d9ed" d="M0 470Q750 610 1440 466V820H0" />
        {list(25).map((i) => (
          <use
            key={i}
            href="#pine"
            transform={`translate(${i * 62} ${534 + rand(i) * 54}) scale(${rand(i) * 0.55 + 0.37})`}
          />
        ))}
        {[
          [120, 544, 1.28],
          [280, 550, 0.85],
          [425, 559, 0.63],
          [960, 570, 0.8],
          [1130, 540, 1.12],
          [1320, 543, 1.36],
        ].map(([x, y, s]) => (
          <use key={x} href="#cabin" transform={`translate(${x} ${y}) scale(${s})`} />
        ))}
        <path fill="url(#snow)" d="M0 526Q450 590 804 568T1440 517V820H0" />
        {[
          [0, 626, 2.78],
          [84, 590, 1.28],
          [362, 561, 0.94],
          [1045, 554, 0.97],
          [1360, 593, 1.66],
          [1450, 621, 2.8],
        ].map(([x, y, s]) => (
          <use key={x} href="#pine" transform={`translate(${x} ${y}) scale(${s})`} />
        ))}
        <path fill="url(#snow)" d="M0 583Q220 613 488 587T999 591Q1273 625 1440 563V820H0" />
        <path fill="#fff" opacity=".54" d="M0 667Q324 590 732 637T1440 656V734Q1150 674 870 713T0 728" />
        {list(88).map((i) => (
          <ellipse
            key={i}
            fill={i % 2 ? '#6497b5' : 'white'}
            opacity=".34"
            cx={rand(i) * 1440}
            cy={620 + rand(i + 98) * 205}
            rx={1 + rand(i + 80) * 14}
            ry="2"
          />
        ))}
        <path fill="url(#snow)" d="M0 727Q179 716 460 820H0M1440 719Q1160 759 1022 820H1440" />
        {list(3).map((i) => (
          <g key={i} transform={`translate(${480 * i} -14)`}>
            <path stroke="#102532" fill="none" strokeWidth="6" d="M0 0Q240 150 480 0" />
            {list(11).map((j) => {
              const t = (j + 0.5) / 11
              return (
                <g key={j} transform={`translate(${480 * t} ${300 * t * (1 - t)}) rotate(${(t - 0.5) * 62})`}>
                  <rect x="-6" y="-1" width="12" height="13" rx="3" fill="#172f30" />
                  <circle cy="18" r="40" fill="url(#glow)" />
                  <ellipse
                    cy="17"
                    rx="8"
                    ry="11"
                    fill={['#ffe894', '#ff6f56', '#79ecbd', '#ffd04f'][(i + j) % 4]}
                  />
                  <ellipse cx="-3" cy="15" rx="2" ry="5" fill="white" opacity=".8" />
                </g>
              )
            })}
          </g>
        ))}
      </svg>
      <div className="flakes">
        {list(44).map((i) => (
          <i
            key={i}
            style={{
              left: `${rand(i) * 100}%`,
              animationDelay: `-${rand(i + 5) * 15}s`,
              animationDuration: `${7 + rand(i + 24) * 9}s`,
              width: 3 + rand(i) * 6,
            }}
          />
        ))}
      </div>
    </>
  )
})

function Mascots() {
  return (
    <svg className="friends" viewBox="0 0 1280 720" aria-hidden>
      <defs>
        <g id="eye">
          <ellipse rx="10" ry="16" fill="#252638" />
          <circle r="3.5" cx="2" cy="-7" fill="white" stroke="none" />
        </g>
        <g id="puff" fill="#fff">
          <circle r="19" />
          <circle cx="-23" r="13" />
          <circle cx="-17" cy="-31" r="8" />
          <circle cx="-47" cy="-19" r="5" />
        </g>
        <g id="flag">
          <path d="M-12 100L0 0" stroke="#eac188" strokeWidth="7" />
          <circle r="7" fill="#ffcf53" />
          {list(4).map((i) =>
            list(6).map((j) => (
              <rect
                key={j}
                x={-j * 15 - 16}
                y={5 + i * 15 + Math.sin(j) * 4}
                width="16"
                height="16"
                fill={(i + j) % 2 ? '#fff6dc' : '#192c38'}
                transform="skewX(-7)"
              />
            )),
          )}
        </g>
      </defs>
      <use href="#flag" transform="translate(410 282) rotate(-22)" />
      <use href="#flag" transform="translate(870 282) scale(-1 1) rotate(-22)" />
      <ellipse fill="#43789c" opacity=".28" cx="261" cy="607" rx="154" ry="17" />
      <ellipse fill="#43789c" opacity=".28" cx="1020" cy="611" rx="133" ry="17" />
      <use href="#puff" transform="translate(114 588)" />
      <use href="#puff" transform="translate(1152 592) scale(-1 1)" />
      <g id="flag-dino" className="runner" stroke="#143440" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <g transform="translate(92 332) rotate(-9 170 150)">
          <path fill="#ffb643" d="M32 176Q3 130 58 159Q34 104 91 132Q74 76 130 112Q113 41 177 81L120 191Z" />
          <path fill="#169777" d="M128 186L66 203Q40 178 28 201Q21 216 53 246Q61 255 78 244L150 218Z" />
          <path
            fill="#34c69b"
            d="M180 59Q128 72 107 118Q65 211 6 154Q-12 147 3 179C23 225 83 240 132 229Q169 239 203 226L239 249Q261 257 272 212Q276 184 247 193L226 204Q249 166 225 140Q287 165 306 121Q324 69 240 71Q225 33 180 59Z"
          />
          <path
            fill="#fff0a7"
            stroke="none"
            d="M164 230Q187 226 199 224L221 202Q241 175 223 143Q182 157 164 230"
          />
          <path fill="#f33939" d="M137 129Q79 66 20 89L41 103L18 116Q83 103 122 149Z" />
          <path fill="#ec3431" d="M137 107Q171 138 226 136Q244 138 231 161Q165 165 124 133Z" />
          <path
            fill="#2dbc92"
            d="M137 160Q88 164 100 184Q110 203 149 184M227 170Q257 185 269 164Q273 151 251 150"
          />
          <use href="#eye" transform="translate(201 88)" />
          <circle fill="#143440" cx="284" cy="91" r="3" />
          <ellipse cx="179" cy="106" rx="14" ry="8" fill="#ff9476" stroke="none" />
          <path d="M222 105Q242 142 268 113Z" fill="#612136" strokeWidth="4" />
          <path fill="#e73330" d="M135 64Q114 18 89 25Q142-42 214 36Z" />
          <path fill="#fff9e4" d="M123 57Q167 14 218 29Q243 37 228 58Q180 50 141 83Q118 87 123 57Z" />
          <circle fill="#fff9e4" cx="88" cy="22" r="20" />
          <path stroke="#92f3b9" strokeWidth="8" d="M150 94l3-4M69 190l-7 3M85 182l1-3" />
        </g>
      </g>
      <g
        className="runner bird"
        id="flag-duck"
        stroke="#402731"
        strokeWidth="6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <g transform="translate(915 353) rotate(9 130 130)">
          <path
            fill="#f5852e"
            d="M107 187L52 223Q9 179 9 205Q10 233 49 256L130 211M170 208L215 243Q236 253 259 211Q273 182 225 203L192 179Z"
          />
          <path fill="#108363" d="M173 119Q217 83 301 121L271 126L282 150Q225 115 203 154Z" />
          <path
            fill="#ffc02e"
            d="M89 48Q42 63 46 131Q10 225 130 230Q220 231 261 160Q277 128 215 145Q229 60 152 41Q166 9 144 13L119 35Q97 0 89 12Q78 24 89 48Z"
          />
          <path fill="#fff2ae" stroke="none" d="M66 152Q28 209 109 225Q141 228 157 218Q157 146 66 152" />
          <path fill="#17885d" d="M49 129Q122 153 198 110Q223 101 218 134Q136 185 43 152Z" />
          <path fill="#ffab21" d="M166 167Q202 132 247 160Q269 185 216 183Q192 207 171 189" />
          <use href="#eye" transform="translate(87 95)" />
          <ellipse stroke="none" fill="#ff8550" cx="114" cy="113" rx="16" ry="9" />
          <path fill="#fb7331" d="M53 92Q-18 95 41 113Q45 131 67 107Z" />
          <path fill="none" strokeWidth="14" d="M40 82Q62-9 140 23Q184 39 181 75" />
          <path stroke="#f04340" strokeWidth="6" fill="none" d="M40 82Q62-9 140 23Q184 39 181 75" />
          <circle fill="#b12331" cx="181" cy="89" r="41" />
          <circle fill="#f0443d" cx="190" cy="88" r="34" />
          <path stroke="#ff8c66" strokeWidth="8" d="M174 73q5-8 17-8" fill="none" />
        </g>
      </g>
      <g fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round">
        <path d="M50 449h45M21 482h45M1189 471h71M1210 504h23" />
      </g>
    </svg>
  )
}
export function Logo() {
  return (
    <>
      <Mascots />
      <Letters />
    </>
  )
}
