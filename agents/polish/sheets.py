from pathlib import Path
import sys
from PIL import Image, ImageDraw

shots = Path(__file__).parent / 'shots'
prefix = sys.argv[1]
names = 'title riddle drawing name lobby guessing podium champion share creatures detail credits'
for width, w, h, cols in [(390, 260, 563, 4), (844, 500, 231, 3), (1280, 544, 306, 3)]:
    sheet = Image.new('RGB', (cols*(w+12)+12, (12//cols)*(h+34)+12), '#172d4b')
    draw = ImageDraw.Draw(sheet)
    for i, name in enumerate(names.split()):
        im = Image.open(next(shots.glob(f'{prefix}-{width}-{name}.*')))
        im.thumbnail((w,h), Image.Resampling.LANCZOS)
        x, y = 12+i%cols*(w+12), 12+i//cols*(h+34)
        draw.text((x,y), f'{width} / {name}', fill='#fff5db')
        sheet.paste(im,(x+(w-im.width)//2, y+20+(h-im.height)//2))
    sheet.save(shots/f'{prefix}-{width}.jpg', quality=93)
