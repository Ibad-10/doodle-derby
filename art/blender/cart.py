# Axles, sprung deck, loose-footed mainsail. Wheel centre is the axle origin.
for y in (-.49, .49):
    rod(ink, (-.477,y,-.58), (.477,y,-.58), .058)
    for d in (-1,1):
        rod(gold, (.36*d,y,-.59), (.29*d,y,-.35), .053)
node('Axles')
lathe(ink, [(-.102,.204),(-.074,.27),(.074,.27),(.102,.204)], rot=(0,half,0), n=12)
if not low:
    lathe(red, [(-.108,.163),(.108,.163)], rot=(0,half,0))
box(cream, (0,0,0), (.229,.052,.32), .014)
rod(gold, (-.126,0,0), (.126,0,0), .079, 6)
node('Wheel', (-.433,-.49,-.58))
lathe(teal, [(-.41,.24),(-.34,.329),(-.21,.39),(-.17,.38)], width=2.04)
lathe(gold, [(-.24,.395),(-.185,.4)], width=2.04)
lathe(ink, [(-.18,.31),(-.16,.305)], width=2.14)
rod(wood, (0,.55,-.26), (0,.55,.76), .044)
rod(wood, (0,.57,-.095), (0,-.75,-.095), .033)
ball(gold, (0,.55,.76), (.071,.071,.073), 6)
for y in (-.35,.35):
    ball(cream, (-.317,y,-.29), (.074,.108,.073), 6)
    ball(ink, (-.379,y,-.29), (.02,.054,.053), 5)
node('Hull')
for j in range(4):
    rows = []
    for t in (j/4,(j+1)/4):
        edge = []
        for i in range(6):
            u = i/5
            edge.append((-.19*sin(pi*u)*(1-.6*t), -u*(1.28-1.02*t), .845*t))
        rows.append([(x-.012,y,z) for x,y,z in edge] + [(x+.012,y,z) for x,y,z in reversed(edge)])
    rings(red if j % 2 else cream, rows)
node('Sail', (0,.55,-.09))
