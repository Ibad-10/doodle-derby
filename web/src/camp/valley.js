// Paint the paper layers once per layout, behind the moving toy.
export function valley(canvas, w, h, room, world, dpr = Math.min(2, devicePixelRatio)) {
  const desert = world === 'desert', jungle = world === 'jungle', candy = world === 'candy'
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
  if (jungle || candy) {
    rect(0,0,w,h,jungle ? fade(0,mid,'#119ead','#9eebd3','#fff0a0') : fade(0,mid,'#9286ef','#ffbcdf','#ffedcc'))
    glow(w*.77,mid*.54,154*unit,'#fff295')
    oval(w*.77,mid*.54,45*unit,45*unit,'#fff5b6')
    for (let x = 0; x < w+140*unit; x += unit*105) {
      const y = mid - unit*(76+random()*125)
      rect(x-98*unit,y,184*unit,h,jungle ? '#389667' : '#e68b65',76*unit)
      if (candy) {
        rect(x-98*unit,y+51*unit,184*unit,13*unit,'#ffe9b7')
        for (let i=-1;i<=1;i++) oval(x+i*36*unit,y+27*unit,8*unit,8*unit,'#924444')
      } else {
        oval(x-43*unit,y+27*unit,84*unit,52*unit,'#61b649')
        oval(x+29*unit,y,60*unit,48*unit,'#92ca47')
      }
    }
    rect(0,mid-75*unit,w,h,jungle ? '#29c5bd' : '#ffd994')
    if (jungle) for (let i=0;i<28;i++) oval(w*random(),mid-unit*(28+45*random()),28*unit,2*unit,'#e0fff0')
    for (const side of [-1,1]) {
      local((side<0?.086:.914)*w,mid,unit*(mobile?.76:1),() => {
        if (candy) {
          rect(-9,-220,18,220,snow,9)
          oval(0,-202,77,77,side<0?'#f3316a':'#16bcb3')
          c.beginPath()
          for (let i=0;i<190;i++) c.lineTo(i*.348*Math.cos(i*.085),-202+i*.348*Math.sin(i*.085))
          c.strokeStyle=snow; c.lineWidth=12; c.lineCap='round'; c.stroke()
          for (const d of [-1,1]) oval(d*19,-97,26,13,'#a047ac',-d*.51)
        } else {
          rect(-16,-205,32,210,'#713b2a',12)
          for (let i=-2;i<=2;i++) oval(44*i,-219+17*Math.abs(i),77,31,['#0b8563','#39b84a','#99db3a','#44ac36','#086744'][i+2],i*.38)
          for (const d of [-1,1]) oval(17*d,-177,19,20,'#ac6028')
          for (let i=-2;i<=2;i++) oval(27*i,-43,23,74,i%2?'#12683f':'#52bf49',i*.53)
          for (let j=0;j<5;j++) oval(16*Math.cos(j*1.257),-90+16*Math.sin(j*1.257),15,12,'#fe526a')
          oval(0,-90,11,11,sun)
        }
      },side*.1)
    }
  } else if (desert) {
    rect(0,0,w,h,fade(0,mid,'#16779c','#61c9d1','#fff0c1','#ffb36d'))
    const x = w*.83, y = mid*.62
    glow(x,y,162*unit,'#fff69a')
    oval(x,y,58*unit,58*unit,'#fff4ac')
    for (let i=0;i<14;i++) {
      const x=random()*w, y=(.25+.42*random())*mid
      rect(x-64*unit,y,(75+random()*120)*unit,6*unit,'#ffffe989',5*unit)
    }
    function mesa(x,s) {
      local(x,mid,s,() => {
        path('M-162 0L-99 -87L-87 -94L-69 -206Q-68 -219 -54 -219L58 -219Q68 -219 69 -209L85 -124L154 0Z','#db7650')
        path('M16 -219H58Q68 -219 69 -209L85 -124L154 0H33Z','#ab4d46')
        path('M-73 -183L64 -186L66 -172L-75 -169Z M-83 -116L85 -122L91 -109L-85 -99Z','#ffb36888')
        rect(-74,-224,147,16,'#fca25f',6)
        path('M-114 0L-74 -72L-67 -140H-35L-29 -61L4 0Z','#ed9256')
      })
    }
    for (let i=0;i<7;i++) mesa(w*i/6,unit*(.36+.46*random()))
    mesa(w*.09,unit*1.12)
    mesa(w*.95,unit*.95)
    oval(w*.4,mid+h*.19,w*1.24,h*.32,'#ffbb67')
    oval(w*.8,mid+h*.21,w*.88,h*.33,'#fca053')
    rect(0,mid-28*unit,w,h,'#ffc875')
    for (const side of [-1,1]) {
      local((side<0?.13:.89)*w,mid,unit*(mobile?.72:1),() => {
        path('M0 0V-155 M0 -99Q-44 -94 -44 -117V-136 M0 -67Q38 -62 38 -86V-110',null,'#146c5b',28)
        path('M-6 0V-155 M-5 -95Q-49 -90 -49 -117V-136 M6 -64Q34 -62 34 -86V-110',null,'#52ae72',11)
        for (const a of [-1,0,1]) oval(6*a,-174,6,11,'#ef4662',a*.75)
        oval(0,-167,6,5,sun)
      },side*.08)
    }
  } else {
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
  }
  const rail = mid - unit*9
  rect(0,rail-36*unit,w,14*unit,'#9b5242')
  rect(0,rail-41*unit,w,9*unit,desert?'#ffc486':snow)
  for (let x=11*unit;x<w+36;x+=86*unit) {
    rect(x-7*unit,rail-57*unit,15*unit,60*unit,'#b46747',4)
    oval(x,rail-55*unit,11*unit,6*unit,desert?'#ffc486':snow)
    local(x,rail-42*unit,unit,() => {
      path('M0 0Q43 22 86 0',null,ink,2)
      for (let j=0;j<3;j++) local(17+j*26,j===1?10:6,1,() => {
        path('M-11 0L0 24 11 0Z',[red,sun,'#239478'][j])
      },(1-j)*.31)
    })
  }
  const grass = fade(mid,h,'#b9e94f','#7cc94a','#36a657'), jelly = fade(mid,h,'#ff9ec9','#ff6d9d','#ec407d')
  oval(w*.47,mid+h*.29,w*1.36,h*.31,jungle ? grass : candy ? jelly : desert ? fade(mid,h,'#ffc66d','#ffdf96','#ffb061') : fade(mid-h*.03,h,'#c6e5f3','#fffcf0','#c4e3f4'))
  for (let i = 0; i < 110; i++) {
    const x=random()*w, y=mid+random()*(h-mid)
    if (candy) oval(x,y,6,2,[snow,'#43e3de',sun,'#89419f'][i%4],random()*3)
    else oval(x,y,random()*6,1.6,random()>.5?(desert?'#af61364d':'#649ac231'):'#ffffffca')
  }
  if (!room) {
    // Two cut-out fans lean into the frame.
    for (const s of [-1,1]) {
      const x = (s<0?.095:.905)*w, y = mobile?h*.875:h*.762
      local(x,y,unit*(mobile?.73:1.05),() => {
        c.scale(-s,1)
        c.rotate(.12)
        const bunny=s>0, coat=bunny?'#fffbf0':ink, hat=bunny?red:'#1e9279'
        oval(0,1,63,10,desert?'#ab4d4666':'#6798be5e')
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
          if (desert || jungle || candy) {
            rect(-36,-158,68,45,'#ffe79c',12)
            rect(-36,-129,68,12,red)
            oval(0,-114,66,9,'#e49337')
          } else {
          path('M-44 -108 Q-33 -172 22 -135L44 -103Z',hat)
          oval(-11,-147,12,12,sun)
          rect(-49,-119,97,18,hat,9)
          for (let i=-38;i<42;i+=11) rect(i,-116,4,12,'#71ceb0',2)
          }
        }
        rect(-40,-62,81,15,hat,7)
        rect(-21,-56,17,33,hat,5)
        rect(-21,-35,17,5,sun)
      })
    }
  }
  for (const s of [-1,1]) {
    oval(s===1?w:0,h*1.085,w*.52,h*(mobile?.23:.272),jungle ? '#2b964e' : candy ? '#fff6ea' : desert ? fade(h*.81,h,'#ffe299','#f09149') : fade(h*.81,h,'#fffffa','#b1d7ed'))
    oval(s===1?w:0,h*1.104,w*.3,h*.205,jungle ? '#196a50' : candy ? '#ffb4ce' : desert?'#ffcf75':'#f3fbfe')
  }
  // Garland, two scallops meeting above the title.
  for (let j=0;j<2;j++) {
    const start = j*w/2, sag = h*(mobile?.101:.135)
    path(`M${start} -12 Q${start+w*.25} ${sag*2} ${start+w*.5} -12`,null,'#122a3c',3)
    const n = mobile ? 5 : 11
    for (let i=0;i<n;i++) {
      const f=(i+.5)/n, x=start+f*w*.5, y=-12+4*f*(1-f)*(sag+6)
      local(x,y,unit,() => {
        if (desert || jungle || candy) {
          path('M-19 0L0 35 19 0Z',[red,sun,'#146c5b'][(i+j)%3])
          rect(-15,4,30,3,'#fff4da')
          return
        }
        const color=['#ff7b5d','#ffdd72','#7cffcb','#ffdf71'][(i+j)%4]
        rect(-4,0,8,9,ink,2)
        glow(0,14,30,color+'aa')
        oval(0,14,6,9,color)
        oval(-1,13,3,6,'#fff9cb')
      },(f-.5)*.91)
    }
  }
}
