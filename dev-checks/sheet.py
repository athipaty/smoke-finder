import sys,glob
from PIL import Image
d=sys.argv[1];f=sorted(glob.glob(f'{d}/*.png'));c=int(sys.argv[2]) if len(sys.argv)>2 else 6
im=[Image.open(x).convert('RGB') for x in f];r=-(-len(im)//c);o=Image.new('RGB',(c*400,r*770),'magenta')
for k,i in enumerate(im):o.paste(i,(k%c*400,k//c*770))
o.save(f'{d}.png')
