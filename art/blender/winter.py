"""The boot foot and steel blade are contact parts. Their fittings are separate."""
leather, brass, rubber = 'da374e', 'ffbc39', '292540'
box(rubber, (0,0,-.372), (1.52,1.36,.218), .107)
for j in range(-2,3):
    box('423146', (j*.276,0,-.463), (.175,1.27,.078))
box(brass, (0,0,-.257), (1.5,1.34,.091), .04)
ball(leather, (-.216,0,-.107), (.577,.663,.384), 12)
lathe(leather, [(-.284,.51),(-.07,.513),(.21,.407),(.51,.414)], (.225,0,0), width=1.29)
ball('f55854', (-.493,0,-.091), (.312,.579,.303), 8)
for d in [-1,1]:
    box('ae253f', (.442,d*.481,.167), (.14,.064,.65), .03)
node('Boot')

lathe(leather, [(.39,.413),(.68,.42),(1.08,.444),(1.31,.434)], (.225,0,0), width=1.26)
lathe('9d243e', [(1.056,.456),(1.19,.472)], (.225,0,0), width=1.26)
lathe(cream, [(1.135,.461),(1.195,.51),(1.394,.509),(1.463,.441)], (.225,0,0), width=1.28)
lathe(ink, [(1.452,.392),(1.47,.345)], (.225,0,0), width=1.25)
for j in range(4):
    z = .29+j*.211
    for d in [-1,1]:
        if not low:
            ball(brass, (-.154,d*.299,z), (.097,.073,.072), 5)
        rod(cream, (-.192,d*.276,z),(-.213,-d*.276,z+.159),.04,5)
node('Leg')

# The scoop faces +X. Extrude its curved profile along the axle.
steel, edge = '91b6c9', '45627c'
steps = 4 if low else 8
def curve(z):
    return 1.23*z*z-.116


def sweep(y, width, depth, color):
    rows = []
    for j in range(steps+1):
        z = -.393 + .786*j/steps
        x = curve(z)
        rows.append([(x-depth,y-width,z),(x+.034,y-width,z),(x+.034,y+width,z),(x-depth,y+width,z)])
    rings(color, rows)


sweep(0,2.56,.034,steel)
for i in range(-3,4):
    y = i*.817
    sweep(y,.062,.103,edge)
    if not low:
        for z in [-.281,.291]:
            ball('f4f4d9', (curve(z)-.109,y,z), (.025,.046,.046), 5)
box(rubber, (.093,0,-.389), (.206,5.17,.146), .038)
box(red, (.073,0,.393), (.184,5.15,.12), .052)
for d in [-1,1]:
    box(brass, (.038,d*2.53,.009), (.18,.099,.857), .036)
node('Blade')

lathe(ink, [(.18,.102),(.74,.102)], n=8)
box('ed5539', (0,0,.798), (.675,.62,.549), .105)
box(ink, (0,0,.811), (.692,.634,.303), .053)
for d in [-1,1]:
    for j in [-1,0,1]:
        box(gold, (.35*d,j*.207,.81), (.024,.102,.3), 0, (.35,0,0))
        box(gold, (j*.21,d*.318,.81), (.101,.025,.3), 0, (0,.35,0))
lathe(ink, [(1.049,.196),(1.14,.175)], n=8)
node('Motor')
lathe('ffae13', [(1.122,.133),(1.31,.127),(1.369,.081)], n=8)
node('Beacon')

# A rolling crest with a few chips of powder at its tip.
for j in range(7):
    t = j/6
    ball('dcf4ff', (.24+.34*sin(t*pi),.16*sin(j*4),-.32+.857*t),
         (.18-.09*t,.34-.22*t,.17-.073*t), 5)
node('Curl')
