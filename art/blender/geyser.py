for i in range(9):
    a = i*tau/9
    ball([wood,rust,'a44438'][i%3], (.701*cos(a),.701*sin(a),.04),
         (.19,.284,.16+.058*sin(i*7)), 6, (0,.24,a))
lathe(green, [(.022,.676),(.083,.635),(.09,.57)])
lathe(teal, [(.085,.575),(.107,.493)])
node('Vent')
lathe('25c8dc', [(-1.1,.57),(-.62,.42),(.24,.34),(.81,.56),(.94,.52),(1.06,.22)])
for i in range(7):
    a = i*tau/7
    ball(ice if i%2 else '32e3ea', (.495*cos(a),.495*sin(a),.69), (.3,.254,.402), 6, (0,.32,a))
    if not low:
        ball('62efff', (.39*cos(a),.39*sin(a),-.12), (.09,.14,.92), 6, (0,.07,a))
node('Jet')
