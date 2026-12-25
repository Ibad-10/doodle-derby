ball(ink,(0,0,0),(1,1.28,.288),12)
lathe(green, [(.05,.98),(.183,.96),(.255,.84),(.29,.69)],width=1.27)
rod(gold,(-.8,0,.331),(.84,0,.331),.067)
for d in (-1,1):
    for x in (-.62,0,.62):
        ball(wood,(x,d*(1.2-.38*abs(x)),-.167),(.19,.178,.144),6)
    ball(cream,(-.9,d*.32,.014),(.124,.178,.153))
    ball(ink,(-.998,d*.32,.02),(.055,.081,.092),6)
node('Shell')
ball(ink,(0,0,0),(.45,.45,.45),10)
for d in (-1,1):
    rod(ink,(.06,d*.24,.25),(.1,d*.44,.695),.031)
    ball(gold,(.1,d*.44,.7),(.089,.089,.089),6)
node('Head')
# Half ellipsoid, origin on the centre pin. Mirror the other wing about Z.
rows = []
for z, scale in [(-.045,.89),(0,1),(.17,.934),(.343,.75),(.46,.49),(.52,.21)]:
    rows.append([(.964*scale*cos(i*pi/10),1.278*scale*sin(i*pi/10),z) for i in range(11)])
rings('08946e',rows)
for x,y,z in [(-.53,.37,.425),(.53,.37,.425),(0,.91,.371)]:
    ball(gold,(x,y,z),(.153,.153,.052),6,(-y*.51,x*.69,0))
node('Wing',(0,.02,.36))
