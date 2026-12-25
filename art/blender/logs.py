lathe('a34b2e',[(-1.207,.189),(-1.04,.35),(-.92,.398),(.92,.398),(1.04,.35),(1.207,.189)])
for d in (-1,1):
    rod(wood,(0,0,.61*d),(0,0,.76*d),.414,12)
    for j,c in enumerate((cream,rust,cream,wood)):
        rod(c,(0,0,(1.205+.006*j)*d),(0,0,(1.212+.006*j)*d),.192-.048*j,10)
    if not low:
        for i in range(4):
            rod('d57944',(.391*cos(i*half),.391*sin(i*half),.24*d),
                (.391*cos(i*half),.391*sin(i*half),.563*d),.016,5)
lathe(gold,[(-.092,.425),(.092,.425)])
node('Log')
rod(wood,(0,0,0),(0,0,1),.044,6)
for z in (.09,.969):
    lathe(gold,[(z-.02,.078),(z+.02,.078)],n=6)
node('Rope')
