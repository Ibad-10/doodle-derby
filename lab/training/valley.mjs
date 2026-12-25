// Paint the paper layers once per layout, behind the moving toy.
export function valley(canvas, w, h, room) {
  const dpr = Math.min(2, devicePixelRatio)
  canvas.width = w*dpr
  canvas.height = h*dpr
  const c = canvas.getContext('2d')
  c.scale(dpr,dpr)
  let seed = 19
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const sky = room ? .75 : .60
  const unit = Math.min(h/720,w/480)
  const mid = h*sky
  const mobile = w/h < .85
  const snow = '#fffcf1', ink = '#18384a', red = '#e54245', sun = '#ffcd54'
  function rect(x,y,w,h,fill,r = 0) {
    c.fillStyle = fill
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    c.fill()
  }
  function oval(x,y,w,h,fill,angle = 0) {
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x,y,w,h,angle,0,Math.PI*2)
    c.fill()
  }
  function path(d,fill,stroke,width) {
    const p = new Path2D(d)
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (stroke) {
      c.lineJoin = c.lineCap = 'round'
      c.strokeStyle = stroke
      c.lineWidth = width
      c.stroke(p)
    }
  }
  function local(x,y,s,paint,turn = 0) {
    c.save()
    c.translate(x,y)
    c.rotate(turn)
    c.scale(s,s)
    paint()
    c.restore()
  }
  function fade(y,end,...colors) {
    const g = c.createLinearGradient(0,y,0,end)
    colors.forEach((color,i) => g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function glow(x,y,r,color) {
    const g = c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'#ffffff00')
    rect(x-r,y-r,r*2,r*2,g)
  }
  function star(x,y,s) {
    local(x,y,s,() => path('M0 -10 Q1 -1 7 0 Q1 1 0 10 Q-1 1 -7 0 Q-1 -1 0 -10','#fff8d5'))
  }
  rect(0,0,w,h,fade(0,mid,'#102b50','#20618a','#66bed2','#ffe7bc'))
  for (let i=0;i<w*h/3600;i++) {
    const x = random()*w, y = random()*mid, s = random()**2*2+.6
    if (i%13 === 0) star(x,y,s*.6)
    else oval(x,y,s,s,'#edffffa6')
  }
  const span = mobile ? w : w/2
  for (let i=0;i<2*w/span+2;i++) {
    local((i*.52-.17)*span,mid,(.74+random()*.62)*unit,() => {
      path('M-310 0 L-12 -246 Q0 -257 13 -242 L287 0Z','#7cb4c5')
      path('M0 -251 L13 -242 287 0 61 0Z','#5185a0')
      path('M-112 -163 L-12 -246 Q0 -257 13 -242 L99 -166 64 -178 48 -152 16 -184 -3 -164 -30 -194 -74 -157 -69 -184Z','#e3f6fc')
      path('M0 -251 L13 -242 99 -166 64 -178 48 -152 16 -184Z','#bcdfed')
    })
  }
  oval(w*.33,mid+h*.138,w*1.25,h*.308,'#a9d6e8')
  oval(w*.79,mid+h*.155,w*.82,h*.299,'#deeff7')
  function fir(x,y,s,tint = false) {
    local(x,y,s,() => {
      oval(1,1,53,7,'#618caf55')
      rect(-7,-60,14,61,'#85423c',3)
      for (let i=0;i<3;i++) local(0,-12-i*39,1-.158*i,() => {
        path('M0 -104 Q24 -75 54 -8 Q56 5 1 8 Q-55 5 -54 -9Z',tint?'#588c9e':'#116062')
        path('M-51 -10 Q10 4 51 -16 L54 -8 Q56 5 1 8 Q-55 5 -54 -9Z',tint?'#437f94':'#124559')
        path('M-47 -20 Q-20 -67 -6 -97 Q0 -109 6 -98 L49 -23 Q48 -16 37 -16 Q22 -3 10 -15 Q0 -4 -15 -14 Q-21 -5 -35 -16 Q-51 -12 -47 -20Z',tint?'#b8deef':'#d6edfb')
        path('M-47 -22 L-6 -97 Q0 -109 6 -98 L48 -24 Q35 -26 24 -20 Q16 -16 9 -23 Q-5 -14 -16 -21 Q-26 -14 -33 -22Z',tint?'#e0f5fa':snow)
      })
    }, random()*.13-.065)
  }
  for (let x=-20;x<w+30;x+=31*unit) fir(x,mid-24*unit,(.33+random()*.53)*unit,true)
  rect(0,mid-27*unit,w,h,fade(mid-27*unit,h,'#d5edf5','#fffdf3','#badfee'))
  function chalet(x,y,s) {
    local(x,y,s,() => {
      oval(0,2,123,12,'#5386aa57')
      rect(-66,-123,22,64,'#853839',3)
      rect(-70,-127,30,10,snow,5)
      path('M-86 0V-70L0 -125 86 -70V0Z','#ab5237')
      for (let i=0;i<7;i++) rect(-88,-9-i*10,176,3,'#854431')
      path('M-103 -62L0 -144 103 -62',null,'#702f36',17)
      path('M-109 -72L0 -154 109 -72',null,'#bfd9ee',19)
      path('M-109 -77L0 -157 109 -77',null,snow,16)
      rect(-16,-54,32,55,'#622e36',6)
      for (const a of [-48,48]) {
        glow(a,-41,56,'#ffb939df')
        rect(a-16,-57,32,34,'#ffe88b',2)
        rect(a-2,-57,4,34,'#a85133')
        rect(a-16,-41,32,4,'#a85133')
        rect(a-21,-26,42,7,snow,4)
      }
      glow(0,-95,42,'#ffbc47')
      oval(0,-95,16,16,'#ffe98a')
      rect(-2,-111,4,32,'#994631')
      rect(-16,-97,32,4,'#994631')
      oval(60,1,52,12,snow)
    },-.03)
  }
  for (const side of [-1,1]) {
    const edge = side < 0 ? 0 : w
    if (!mobile || side < 0) chalet(edge-side*w*.149,mid-19*unit,unit*(mobile?.78:1.03))
    fir(edge-side*w*.034,mid-15*unit,unit*1.38)
    fir(edge-side*w*(mobile?.328:.248),mid-22*unit,unit*.78)
    if (!mobile) fir(edge-side*w*.286,mid-18*unit,unit*.58)
    if (mobile && side > 0) fir(edge-w*.184,mid-12*unit,unit*1.07)
  }
  const rail = mid - unit*9
  rect(0,rail-36*unit,w,14*unit,'#9b5242')
  rect(0,rail-41*unit,w,9*unit,snow)
  for (let x=11*unit;x<w+36;x+=86*unit) {
    rect(x-7*unit,rail-57*unit,15*unit,60*unit,'#b46747',4)
    oval(x,rail-55*unit,11*unit,6*unit,snow)
    local(x,rail-42*unit,unit,() => {
      path('M0 0Q43 22 86 0',null,ink,2)
      for (let j=0;j<3;j++) local(17+j*26,j===1?10:6,1,() => {
        path('M-11 0L0 24 11 0Z',[red,sun,'#239478'][j])
      },(1-j)*.31)
    })
  }
  oval(w*.47,mid+h*.29,w*1.36,h*.31,fade(mid-h*.03,h,'#c6e5f3','#fffcf0','#c4e3f4'))
  for (let i = 0; i < 110; i++) {
    const x=random()*w, y=mid+random()*(h-mid)
    oval(x,y,random()*6,1.6,random()>.5?'#649ac231':'#ffffffca')
  }
  if (!room) {
    // Two cut-out fans lean into the frame.
    for (const s of [-1,1]) {
      const x = (s<0?.095:.905)*w, y = mobile?h*.875:h*.762
      local(x,y,unit*(mobile?.73:1.05),() => {
        c.scale(-s,1)
        c.rotate(.12)
        const bunny=s>0, coat=bunny?'#fffbf0':ink, hat=bunny?red:'#1e9279'
        oval(0,1,63,10,'#6798be5e')
        if (bunny) {
          const rim = '#83b2cd'
          oval(0,-52,46,54,rim)
          oval(0,-88,49,45,rim)
          for (const a of [-1,1]) {
            oval(a*44,-57,18,40,rim,a*.83)
            oval(a*22,-132,17,48,rim,a*.19)
          }
        }
        for (const a of [-1,1]) {
          oval(a*21,-5,20,9,bunny?'#eee2ca':sun)
          oval(a*44,-57,15,37,coat,a*.83)
          if (bunny) {
            oval(a*22,-132,14,45,coat,a*.19)
            oval(a*23,-138,7,29,'#ffb9aa',a*.19)
          }
        }
        oval(0,-52,43,51,coat)
        oval(5,-46,32,40,'#fbf7e9')
        oval(0,-88,46,42,coat)
        if(!bunny) for (const a of [-1,1]) oval(8+a*15,-84,22,28,snow)
        for (const a of [-1,1]) {
          oval(11+a*16,-88,5,7,ink)
          oval(12+a*16,-91,2,2,snow)
          oval(10+a*26,-77,6,4,'#ff9990')
        }
        if(bunny) {
          oval(11,-81,5,4,'#b7655d')
          path('M4 -75Q10 -69 16 -75',null,ink,2)
        } else {
          path('M0 -79Q12 -89 27 -78L12 -69Z',sun)
          path('M-44 -108 Q-33 -172 22 -135L44 -103Z',hat)
          oval(-11,-147,12,12,sun)
          rect(-49,-119,97,18,hat,9)
          for (let i=-38;i<42;i+=11) rect(i,-116,4,12,'#71ceb0',2)
        }
        rect(-40,-62,81,15,hat,7)
        rect(-21,-56,17,33,hat,5)
        rect(-21,-35,17,5,sun)
      })
    }
  }
  for (const s of [-1,1]) {
    oval(s===1?w:0,h*1.085,w*.52,h*(mobile?.23:.272),fade(h*.81,h,'#fffffa','#b1d7ed'))
    oval(s===1?w:0,h*1.104,w*.3,h*.205,'#f3fbfe')
  }
  // Garland, two scallops meeting above the title.
  for (let j=0;j<2;j++) {
    const start = j*w/2, sag = h*(mobile?.101:.135)
    path(`M${start} -12 Q${start+w*.25} ${sag*2} ${start+w*.5} -12`,null,'#122a3c',3)
    const n = mobile ? 5 : 11
    for (let i=0;i<n;i++) {
      const f=(i+.5)/n, x=start+f*w*.5, y=-12+4*f*(1-f)*(sag+6)
      local(x,y,unit,() => {
        const color=['#ff7b5d','#ffdd72','#7cffcb','#ffdf71'][(i+j)%4]
        rect(-4,0,8,9,ink,2)
        glow(0,14,30,color+'aa')
        oval(0,14,6,9,color)
        oval(-1,13,3,6,'#fff9cb')
      },(f-.5)*.91)
    }
  }
}
