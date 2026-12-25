# Contact sheet: python sheet.py out.jpg columns width picture...
import sys
from PIL import Image
out, cols, w, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
im = [Image.open(f).convert('RGB') for f in files]
im = [i.resize((w, round(i.height * w / i.width))) for i in im]
h = max(i.height for i in im); rows = -(-len(im) // cols)
s = Image.new('RGB', (cols * w, rows * h))
for n, i in enumerate(im): s.paste(i, (n % cols * w, n // cols * h))
s.save(out, quality=85)
