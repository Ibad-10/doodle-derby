lathe(cream, [(-.45,.4),(-.41,.46),(.39,.574),(.435,.55),(.43,.51),(-.36,.41)], n=20)
lathe(ink, [(-.42,.46),(-.37,.48)], n=16)
lathe(gold, [(.35,.58),(.4,.604),(.46,.59),(.46,.515),(.36,.51)], n=20, caps=False)
for d in (-1,1):
    rod(ink,(0,.48*d,0),(0,.663*d,0),.108)
    rod(gold,(0,.655*d,0),(0,.675*d,0),.064)
node('Pail')
# A separate enamel band, meniscus and rivulets take each instance's dye.
lathe('ffffff', [(-.23,.493),(.06,.536)], n=20)
lathe('ffffff', [(.36,.512),(.425,.522),(.448,.47)], n=20)
for a, h in [(pi,.28),(2.77,.12),(.1,.18)]:
    ball('ffffff', (.574*cos(a),.574*sin(a),.43-h/2), (.053,.073,h/2+.042), 6, (0,.17,a))
node('Dye')
for d in (-1,1):
    rod(ink, (0,.625*d,0), (0,.625*d,.86), .038, 6)
    rod(ink, (0,.625*d,.85), (0,.39*d,1.03), .04, 6)
rod(wood, (0,-.42,1.02), (0,.42,1.02), .068)
tube(gold, [(.11*cos(i*.59),0,1.35+.11*sin(i*.59)) for i in range(10)]
     + [(.08,0,1.04), (0,0,.935), (-.11,0,.98), (-.11,0,1.07)], .036)
node('Hook')
lathe('ffffff', [(-1.19,.11),(-1.14,.36),(-1.03,.55),(-.84,.69),(-.63,.75),(-.43,.734),(-.17,.604),(.22,.285),(.54,.112),(.94,.049),(1.2,.029)], n=20)
node('Glob')
for j in range(3 if low else 6):
    a = j*tau/(3 if low else 6)
    ball('ffffff', (.52*cos(a),.52*sin(a),.036), (.32,.214,.034), 8 if not low else 5, (0,0,a))
lathe('ffffff', [(0,.49),(.03,.717),(.069,.59),(.1,.26)], n=16)
node('Pool')
rows = []
for r,z in [(.25,.03),(.53,.17),(.76,.43),(.68,.44),(.44,.18),(.21,.05)]:
    rows.append([(r*cos(i*pi/16),r*sin(i*pi/16),z*(.67+.31*cos(i*pi/2)+.15*sin(i*3))) for i in range(32)])
rings('ffffff', rows, caps=False)
node('Crown')
ball('ffffff',(0,0,0),(1,1,1),6)
node('Drop')
