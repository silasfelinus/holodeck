"""The crew as they stand on the bridge: each pilot from Kind Robots' own portraits, cut out of its
room, with the cat that sits on that shoulder in the cards the bridge had before. Nothing is drawn
anew: the two pictures of each pilot share a pose, so one is laid over the other and the room is
taken away. The shapes of the cats and of what is left of each room were traced by hand.

    python crew.py KIND_ROBOTS FOLDER        (needs opencv)
"""
import sys
import tempfile

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

PUB=sys.argv[1]+'/public/'; FOLDER=sys.argv[2]; WORK=tempfile.mkdtemp()
IDS={'maribel':'p1-maribel','azure':'p2-azure','solenne':'p3-solenne','vivi':'p4-vivi'}
def halo(rgb,a):
    """The sticker's pale edge, from outside in, up to the ink line."""
    c=rgb.astype(float)/255; mx,mn=c.max(-1),c.min(-1); pale=(mn>.55)|((mx>.75)&(c[...,0]>.7)&(c[...,2]>.6)&(c[...,1]>.35)); out=a<100; k=nd.binary_propagation(nd.binary_dilation(out,iterations=3),mask=(pale|out|nd.binary_dilation(out,iterations=3)))
    return k
for n,p in IDS.items():
    cut=np.array(Image.open(PUB+f'space-princess-vr/bridge/{n}.webp').convert('RGBA')); por=np.array(Image.open(PUB+f'rainbow-princess-portraits/{p}.webp').convert('RGB')); h,w=cut.shape[:2]
    g1=cv2.cvtColor(cut[...,:3],cv2.COLOR_RGB2GRAY); g2=cv2.cvtColor(por,cv2.COLOR_RGB2GRAY); s=cv2.SIFT_create(6000,contrastThreshold=.01); k1,d1=s.detectAndCompute(g1,(cut[...,3]>200).astype('u1')*255); k2,d2=s.detectAndCompute(g2,None); m=[x for x,y in cv2.BFMatcher().knnMatch(d1,d2,k=2) if x.distance<.8*y.distance]
    A,inl=cv2.estimateAffinePartial2D(np.float32([k2[x.trainIdx].pt for x in m]),np.float32([k1[x.queryIdx].pt for x in m]),ransacReprojThreshold=4); print(n,cut.shape,len(m),int(inl.sum()),A.round(3).tolist())
    war=cv2.warpAffine(por,A,(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT); np.savez(f'{WORK}/{n}.npz',cut=cut,war=war,out=halo(cut[...,:3],cut[...,3]))
CAT={'maribel':[(390,12),(383,32),(388,70),(402,96),(398,120),(405,144),(410,160),(418,171),(399,203),(390,235),(383,267),(383,299),(390,310),(374,324),(378,342),(410,345),(416,356),(437,363),(454,356),(453,369),(485,389),(496,398),(512,411),(539,401),(553,374),(555,332),(549,289),(536,241),(520,203),(512,171),(528,152),(534,128),(532,102),(541,64),(547,27),(540,12),(517,32),(485,64),(442,63),(415,29)],
'azure':[(370,97),(361,109),(359,144),(353,174),(361,200),(378,222),(366,237),(366,246),(341,255),(326,263),(316,283),(322,298),(339,298),(352,283),(365,281),(356,305),(347,326),(356,344),(374,343),(383,322),(404,300),(426,300),(430,326),(439,357),(448,400),(454,414),(467,414),(476,383),(487,353),(486,313),(476,274),(463,244),(439,216),(448,196),(450,174),(450,133),(424,142),(396,133),(380,107)],
'solenne':[(420,226),(413,254),(403,287),(395,314),(403,336),(390,358),(368,387),(373,409),(376,428),(388,432),(384,447),(401,458),(422,455),(444,439),(455,450),(482,466),(520,472),(539,455),(545,417),(534,379),(512,352),(519,325),(516,292),(517,254),(514,233),(477,257),(447,254)],
'vivi':[(86,124),(82,143),(84,171),(82,200),(90,226),(102,234),(90,245),(83,262),(75,291),(66,305),(40,298),(34,320),(49,348),(63,356),(78,334),(111,320),(114,315),(130,317),(142,308),(169,311),(174,296),(181,272),(183,255),(169,234),(183,214),(183,181),(178,143),(175,122),(152,152),(116,151)]}
HOLE={'maribel':[(413,300),(424,284),(428,310),(420,330)]}
def poly(pts,shape,grow=0):
    m=np.zeros((shape[0]*4,shape[1]*4),'u1'); cv2.fillPoly(m,[np.int32(np.array(pts)*4)],255); m=cv2.resize(m,(shape[1],shape[0]),interpolation=cv2.INTER_AREA).astype('f4')/255
    return m
for n in CAT:
    z=np.load(f'{WORK}/{n}.npz'); cut,war,out=z['cut'],z['war'],z['out']; h,w=out.shape; cat=poly(CAT[n],(h,w))
    inside=(cut[...,3]>128)
    gc=np.full((h,w),cv2.GC_PR_BGD,'u1'); gc[inside&~out&(cat<.1)]=cv2.GC_PR_FGD; core=nd.binary_erosion(np.pad(inside,((0,60),(0,0)),mode='edge'),iterations=26)[:h]&~nd.binary_dilation(cat>.1,iterations=34); gc[core]=cv2.GC_FGD; gc[~nd.binary_dilation(inside,iterations=2)]=cv2.GC_BGD
    B=np.zeros((1,65)); G=np.zeros((1,65)); cv2.grabCut(cv2.cvtColor(war,cv2.COLOR_RGB2BGR),gc,None,B,G,6,cv2.GC_INIT_WITH_MASK); fg=(gc==1)|(gc==3); lab,k=nd.label(fg); 
    if k: fg=lab==1+np.argmax(nd.sum(fg,lab,range(1,k+1)))
    fg=nd.binary_fill_holes(nd.binary_opening(fg,iterations=2)); np.savez(f'{WORK}/{n}-m.npz',fg=fg,cat=cat)

# ---- by hand: what the cut left of each room, and then the cats
def area(shape): return np.zeros(shape,bool)
H={'maribel':0,'azure':604,'solenne':604+505,'vivi':604+505+599}
def box(shape,n,b,k):
    m=area(shape); q=[int(v*1.1585) for v in b]; x0,x1=[int((v-H[n])/k) for v in (q[0],q[2])]; y0,y1=[int(v/k) for v in (q[1],q[3])]; m[max(0,y0):max(0,y1),max(0,x0):max(0,x1)]=True; return m
for n in CAT:
    z=np.load(f'{WORK}/{n}.npz'); cut,war,out=z['cut'],z['war'],z['out']; q=np.load(f'{WORK}/{n}-m.npz'); fg,cat=q['fg'].copy(),q['cat']; h,w=fg.shape; k=840/h; r,g,b=[war[...,i].astype(int) for i in range(3)]; lum=(r*3+g*6+b)//10; Bx=lambda *b_:box((h,w),n,b_,k)
    if n=='azure':
        p=[((x*1.1585-604)/k,y*1.1585/k) for x,y in [(775,20),(781,45),(786,70),(784,98),(797,104),(796,130),(786,150),(770,166),(766,192),(780,212),(806,217),(845,214),(845,20)]]; fg&=poly(p,(h,w))<.5; low=Bx(525,565,945,725); fg|=low&(cut[...,3]>128)&~out
    if n=='maribel': fg&=~((Bx(452,395,505,600)|Bx(362,575,402,730)|Bx(330,290,420,330))&(g>r-4))
    if n=='vivi': fg&=~((Bx(1835,40,1872,215)|Bx(1548,262,1602,312)|Bx(1885,205,1990,365)|Bx(1865,495,1935,660)|Bx(1846,165,1905,330)|Bx(1655,60,1700,140))&(b>r+22)&(g>r-12))
    if n=='solenne': fg&=~((Bx(1112,195,1160,305)|Bx(1262,195,1330,335)|Bx(1078,480,1130,625)|Bx(1355,625,1405,710)|Bx(1000,690,1040,725)|Bx(1120,60,1145,110)|Bx(1290,60,1330,230))&(lum>165)&(r-b<150)&(r>g))
    fg=nd.binary_opening(fg,iterations=1); lab,c=nd.label(fg); s=nd.sum(fg,lab,range(1,c+1)); fg=np.isin(lab,1+np.flatnonzero(s>1500))
    a=cv2.GaussianBlur(nd.binary_erosion(fg,iterations=1).astype('f4'),(0,0),.9); a=np.clip((a-.15)/.75,0,1)
    # The room's own light: a little darker and toward plum below, and a coral edge from the viewport.
    f=war.astype('f4')/255; y=np.linspace(0,1,h)[:,None,None]; grade=lambda c_:np.clip(c_*(1-.20*y)*np.array([1.0,.95,1.02],'f4')+np.array([.018,.006,.03],'f4')*(1-c_),0,1); f=grade(f)
    d=nd.distance_transform_edt(a>.5); gx=cv2.GaussianBlur(a,(0,0),5); nx=-cv2.Sobel(gx,cv2.CV_32F,1,0); rim=np.clip(1-d/7,0,1)**1.5*(a>.3); f=f+(rim*np.clip(nx*14,0,1))[...,None]*np.array([.42,.22,.24],'f4')+(rim*np.clip(-nx*14,0,1))[...,None]*np.array([.10,.26,.30],'f4')
    # A cat each: fur as fur is, in the same light.
    c=cut[...,:3].astype('f4')/255; L=(c@np.array([.3,.59,.11],'f4'))[...,None]; keep,mul,add={'maribel':(.55,[.98,.86,.80],[.0,.0,.01]),'azure':(.30,[.90,.90,.98],[0,0,0]),'solenne':(.72,[.95,.90,.85],[0,0,0]),'vivi':(.58,[.92,.86,.98],[0,0,0])}[n]
    c=(L+(c-L)*keep)*np.array(mul,'f4')+np.array(add,'f4'); c=grade(np.clip(c,0,1))
    for hh in HOLE.get(n,[]): cat=np.clip(cat-poly(hh,(h,w)),0,1)
    ca=cv2.GaussianBlur(cat,(0,0),.7); shade=cv2.GaussianBlur(cat,(0,0),9); f=f*(1-.45*np.clip(shade-ca,0,1)*a)[...,None]
    f=f*(1-ca[...,None])+c*ca[...,None]; A=np.maximum(a,ca)
    # Nothing see-through keeps the old room's color.
    rgb=np.clip(f,0,1); solid=A>.6; idx=nd.distance_transform_edt(~solid,return_distances=False,return_indices=True); rgb=np.where(solid[...,None],rgb,rgb[idx[0],idx[1]]); im=np.dstack([rgb,A]); im=(im*255).round().astype('u1'); Image.fromarray(im,'RGBA').save(f'{FOLDER}/crew-{n}.webp',quality=90,method=6,exact=True)
# Lilt-7: the same face in the moon's own color, without the sticker's edge.
cut=np.array(Image.open(PUB+'space-princess-vr/bridge/lilt.webp').convert('RGBA')); out=nd.binary_dilation(cut[...,3]<100,iterations=1); c=cut[...,:3].astype('f4')/255; mn=c.min(-1); mx=c.max(-1); edge=nd.binary_propagation(nd.binary_dilation(np.pad(out,1,constant_values=True)[1:-1,1:-1],iterations=3),mask=(mn>.50)|out|nd.binary_dilation(out,iterations=3)); a=cv2.GaussianBlur((~nd.binary_dilation(edge,iterations=2)).astype('f4'),(0,0),1.0)
L=(c@np.array([.3,.59,.11],'f4'))[...,None]; c=(L+(c-L)*.62); c=np.clip(c*np.array([.92,.98,1.0],'f4')+np.array([.02,.03,.04],'f4'),0,1); im=(np.dstack([c,a])*255).round().astype('u1'); Image.fromarray(im,'RGBA').save(f'{FOLDER}/crew-lilt.webp',quality=90,method=6,exact=True)
