"""Generates Fat2Fit icon + splash PNGs into assets/ (run before @capacitor/assets)."""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont
S=1024; os.makedirs('assets',exist_ok=True)
def font(sz):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf','/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p,sz)
    return ImageFont.load_default()
def make(bg=True):
    im=Image.new('RGBA',(S,S),(5,7,13,255) if bg else (0,0,0,0))
    if bg:
        g=Image.new('RGBA',(S,S),(0,0,0,0)); ImageDraw.Draw(g).ellipse((150,100,874,824),fill=(40,80,255,110))
        im=Image.alpha_composite(im,g.filter(ImageFilter.GaussianBlur(120)))
    lay=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(lay); c=S//2; r=300
    d.polygon([(c,c-r),(c+r,c),(c,c+r),(c-r,c)],outline=(79,195,255,255),width=26)
    d.text((c,c),"F2F",font=font(190),fill=(220,240,255,255),anchor='mm')
    glow=lay.filter(ImageFilter.GaussianBlur(28))
    for l in (glow,glow,lay): im=Image.alpha_composite(im,l)
    return im
make().convert('RGB').save('assets/icon-only.png')
make(False).save('assets/icon-foreground.png')
Image.new('RGB',(S,S),(5,7,13)).save('assets/icon-background.png')
sp=Image.new('RGB',(2732,2732),(5,7,13)); sp.paste(make().resize((800,800)).convert('RGB'),(966,966))
sp.save('assets/splash.png'); sp.save('assets/splash-dark.png')
