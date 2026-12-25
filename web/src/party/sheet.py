from PIL import Image, ImageDraw
import sys
import os

for index, batch in enumerate(sys.argv[1:]):
    names = batch.split(',')
    page = Image.new('RGB', (1450, 480 * len(names)), '#444444')
    for i, name in enumerate(names):
        for w, x, width in [(390,0,220), (844,225,580), (1280,810,640)]:
            path = f'{name}_{w}.jpg'
            if not os.path.exists(path):
                print(path)
                continue
            img = Image.open(path)
            img.thumbnail((width,476))
            page.paste(img, (x, i*480+(480-img.height)//2))
        ImageDraw.Draw(page).text((241,i*480+8),name)
    page.save(f'batch{index}.jpg',quality=93)
