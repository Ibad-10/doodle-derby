import type {Creature} from './game'

// Colour the four supplied 200-unit sketches underneath the original open ink lines.
const drawings: Record<string,[string,string][]> = {
  camel:[
    ['#ce7c36','M40 54L66 56 63 101 52 102 50 71 39 68ZM117 53L143 54 153 102 143 103 131 71 119 71Z'],
    ['#f1bb67','M15 28L20 20 38 16 60 17 64 22 61 42 80 44 82 21 92 23 95 41 105 16 112 20 114 40 166 39 163 68 155 104 146 104 144 66 97 61 91 102 77 104 83 63 64 69 45 68 39 60 39 39 24 38Z'],
    ['#513634','M29 25a3 3 0 1 0 1 0M148 96h10v9h-12ZM76 98h13v8H75Z']
  ],
  penguin:[
    ['#f79926','M72 163L45 184 84 189 93 177 131 185 117 159ZM103 33L117 43 97 46Z'],
    ['#244568','M70 49L74 20 84 15 106 28 110 46 100 54 113 64 145 144 114 108 111 151 98 176 61 173 41 156 26 159 16 132 25 91 44 63Z'],
    ['#fff3d7','M73 62Q92 44 101 80Q127 167 87 180Q38 184 52 103ZM79 32a10 10 0 1 0 20 0a10 10 0 1 0-20 0'],
    ['#253456','M87 32a4 4 0 1 0 8 0a4 4 0 1 0-8 0']
  ],
  spider:[
    ['#9f60c3','M67 121L68 108 84 82 106 59 134 37 151 41 151 62 121 101 92 117Z'],
    ['#e4b3ee','M85 90L99 76 114 100 101 112ZM106 59L116 54 132 83 124 95Z'],
    ['#fff7e3','M124 48a7 8 0 1 0 14 0a7 8 0 1 0-14 0M139 54a7 8 0 1 0 14 0a7 8 0 1 0-14 0'],
    ['#422663','M131 50a3 4 0 1 0 6 0a3 4 0 1 0-6 0M145 55a3 4 0 1 0 6 0a3 4 0 1 0-6 0']
  ],
  snake:[
    ['#61bb61','M16 55L22 16 64 21 74 28 65 42 46 44 55 52 77 57 120 44 152 52 174 47 148 43 123 33 79 48 55 42 50 57 55 62Z'],
    ['#bbe36c','M24 45L47 47 58 63 16 55ZM98 41L105 39 109 48 103 51ZM126 38L135 39 137 46 129 44Z'],
    ['#222f44','M35 28a4 4 0 1 0 8 0a4 4 0 1 0-8 0']
  ]
}
export async function colourPicture(c:Pick<Creature,'name'|'doodle'>){
  const name=c.name.toLowerCase()
  if(!drawings[name])return c.doodle
  const img=new Image()
  img.src=c.doodle
  await img.decode()
  const paper=document.createElement('canvas')
  paper.width=paper.height=512
  const pen=paper.getContext('2d')!
  pen.scale(512/200,512/200)
  pen.fillStyle='#fff'
  pen.fillRect(0,0,200,200)
  if(name==='snake')pen.translate(5,50)
  if(name==='camel')pen.translate(0,27)
  if(name==='spider')pen.translate(0,12)
  for(const [colour,path] of drawings[name]){
    pen.fillStyle=colour
    pen.fill(new Path2D(path))
  }
  pen.globalCompositeOperation='multiply'
  pen.drawImage(img,0,0,200,200)
  pen.globalCompositeOperation='source-over'
  pen.fillStyle='#fff4dc3d'
  for(let i=0;i<160;i++){
    pen.fillRect(Math.random()*160,Math.random()*190,Math.random()*35,.6)
  }
  return paper.toDataURL()
}
