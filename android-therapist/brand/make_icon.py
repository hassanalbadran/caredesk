# Generates the CareDesk Therapist icon from one scene description -> SVG (preview/brand) and Android VectorDrawable (launcher, splash, monochrome).
import math, sys
S = 0.088                      # scale of the 1000-unit art inside the 108dp adaptive viewport
CX, CY = 500, 471.5            # art centre
TX, TY = 54 - CX*S, 54 - CY*S

G = {  # gradients (x1,y1,x2,y2 in art units, stops)
 'folder': (0,215,0,795,[(0,'#222C37'),(1,'#141B23')]),
 'pocket': (0,375,0,795,[(0,'#4A5868',.97),(.35,'#1E2733',.99),(1,'#0E141A',1)]),
 'rim':    (205,0,795,0,[(0,'#7B8A9B',.6),(.5,'#C3CFDB',.9),(1,'#7B8A9B',.6)]),
 'paper':  (0,245,0,555,[(0,'#FFFFFF'),(1,'#DDE3EA')]),
 'metal':  (330,223,670,507,[(0,'#7A8794'),(.45,'#333C46'),(1,'#181E24')]),
 'bezel':  (370,235,630,495,[(0,'#A3AEBA'),(.5,'#434D59'),(1,'#1D242B')]),
 'dial':   (410,320,590,420,[(0,'#3A444E'),(1,'#1C2229')]),
}
def rrect(x,y,w,h,r):
    return f"M{x+r},{y} H{x+w-r} A{r},{r} 0 0 1 {x+w},{y+r} V{y+h-r} A{r},{r} 0 0 1 {x+w-r},{y+h} H{x+r} A{r},{r} 0 0 1 {x},{y+h-r} V{y+r} A{r},{r} 0 0 1 {x+r},{y} Z"
def circ(cx,cy,r):
    return f"M{cx-r},{cy} A{r},{r} 0 1 0 {cx+r},{cy} A{r},{r} 0 1 0 {cx-r},{cy} Z"
def tick(cx,cy,r1,r2,deg):
    a=math.radians(deg-90); return f"M{cx+r1*math.cos(a):.2f},{cy+r1*math.sin(a):.2f} L{cx+r2*math.cos(a):.2f},{cy+r2*math.sin(a):.2f}"
POCKET = "M205,375 L355,375 C385,375 405,428 500,428 C595,428 615,375 645,375 L795,375 L795,675 C795,745 745,795 675,795 L325,795 C255,795 205,745 205,675 Z"
RIM = "M205,375 L355,375 C385,375 405,428 500,428 C595,428 615,375 645,375 L795,375"
def pathf(d,fill=None,stroke=None,sw=0,cap='round',op=None): return dict(d=d,fill=fill,stroke=stroke,sw=sw,cap=cap,op=op)
ticks_major=''.join(tick(500,365,97,113,a)+' ' for a in range(0,360,30))
ticks_minor=''.join(tick(500,365,101,111,a)+' ' for a in range(0,360,10) if a%30)
def papers_left():
    el=[pathf(rrect(235,245,230,310,16),fill='g:paper')]
    for i,y in enumerate(range(275,461,37)):
        el.append(pathf(rrect(262,y,22,22,4),stroke='#8E99A4',sw=3))
        el.append(pathf(f"M298,{y+11} H365",stroke='#A6B0BA',sw=3.5))
    el.append(pathf("M267,286 L272,292 L281,280",stroke='#3B4652',sw=3.4))
    return ('group',-7,360,400,el)
def papers_right():
    el=[pathf(rrect(535,245,230,310,16),fill='g:paper')]
    el.append(pathf("M560,335 H600 L615,300 L635,372 L652,285 L670,335 H740",stroke='#3B4652',sw=4.2))  # pulse line
    for cx in (605,695):
        el.append(pathf(circ(cx,452,32),fill='#D5DCE3',stroke='#8E99A4',sw=3))
        el.append(pathf(circ(cx,452,9),fill='#8E99A4'))
    el.append(pathf("M605,420 C605,392 650,408 650,382 M695,420 C695,392 650,408 650,382",stroke='#6F7C89',sw=3.2))
    return ('group',7,640,400,el)
def watch():
    el=[]
    el.append(pathf(circ(500,182,34),stroke='g:bezel',sw=9))
    el.append(pathf("M491,206 H509 V228 H491 Z",fill='g:metal'))
    el.append(pathf(rrect(482,196,36,14,4),fill='g:bezel'))
    for ang in (-34,34):
        el.append(('group',ang,500,365,[pathf("M492,205 H508 V227 H492 Z",fill='g:metal'),pathf(rrect(484,193,32,14,4),fill='g:bezel')]))
    el.append(pathf(circ(500,365,142),fill='g:metal'))
    el.append(pathf(circ(500,365,130),stroke='g:bezel',sw=12))
    el.append(pathf(circ(500,365,120),fill='g:dial'))
    el.append(pathf(ticks_major,stroke='#D2DAE2',sw=3))
    el.append(pathf(ticks_minor,stroke='#9AA5B1',sw=1.6))
    el.append(pathf(circ(500,312,28),fill='#181E24',stroke='#788490',sw=2))
    el.append(pathf("M500,312 L500,292",stroke='#E2E8F0',sw=2.4))
    el.append(pathf(circ(500,312,4),fill='#E2E8F0'))
    el.append(pathf("M500,365 L435,345",stroke='#CBD5E1',sw=5.5))
    el.append(pathf("M500,365 L555,305",stroke='#F8FAFC',sw=4))
    el.append(pathf("M485,382 L555,392",stroke='#94A3B8',sw=2.2))
    el.append(pathf(circ(500,365,8),fill='#E2E8F0'))
    el.append(pathf(circ(500,365,3.5),fill='#1E2733'))
    return el
def scene(mono=False):
    s=[]
    s.append(pathf("M380,210 C380,192 394,180 412,180 L588,180 C606,180 620,192 620,210 L620,240 L380,240 Z",fill='#E6EBEF'))
    s.append(pathf(rrect(205,215,590,580,120),fill='g:folder'))
    s.append(papers_left()); s.append(papers_right()); s+=watch()
    s.append(pathf(POCKET,fill='g:pocket'))
    s.append(pathf(RIM,stroke='g:rim',sw=3))
    return s
def mono_scene():
    return [pathf("M380,210 C380,192 394,180 412,180 L588,180 C606,180 620,192 620,210 L620,240 L380,240 Z",fill='#000000'),
            pathf(rrect(205,215,590,580,120),fill='#000000',op=.55),
            ('group',-7,360,400,[pathf(rrect(235,245,230,310,16),fill='#000000',op=.8)]),
            ('group',7,640,400,[pathf(rrect(535,245,230,310,16),fill='#000000',op=.8)]),
            pathf(circ(500,365,142),fill='#000000'),
            pathf(circ(500,182,34),stroke='#000000',sw=9),
            pathf(POCKET,fill='#000000',op=.9),
            pathf(circ(500,365,112),stroke='#FFFFFF',sw=0)]
# ---------- emitters
def stops_xml(st):
    out=''
    for s in st:
        c=s[1]; a=s[2] if len(s)>2 else 1
        if a<1: c='#%02X%s'%(round(a*255),c[1:])
        out+=f'<item android:offset="{s[0]}" android:color="{c}"/>'
    return out
def svg_defs():
    out='<defs>'
    for k,(x1,y1,x2,y2,st) in G.items():
        out+=f'<linearGradient id="{k}" gradientUnits="userSpaceOnUse" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
        for s in st: out+=f'<stop offset="{s[0]}" stop-color="{s[1]}" stop-opacity="{s[2] if len(s)>2 else 1}"/>'
        out+='</linearGradient>'
    return out+'</defs>'
def svg_el(e):
    if isinstance(e,tuple):
        _,ang,px,py,ch=e; return f'<g transform="rotate({ang} {px} {py})">'+''.join(svg_el(c) for c in ch)+'</g>'
    f=e['fill']; st=e['stroke']
    fa=f'fill="url(#{f[2:]})"' if f and f.startswith('g:') else (f'fill="{f}"' if f else 'fill="none"')
    sa=''
    if st: sa=f'stroke="url(#{st[2:]})"' if st.startswith('g:') else f'stroke="{st}"'; sa+=f' stroke-width="{e["sw"]}" stroke-linecap="round" stroke-linejoin="round"'
    op=f' opacity="{e["op"]}"' if e['op'] else ''
    return f'<path d="{e["d"]}" {fa} {sa}{op}/>'
def svg_full(text=True):
    body=''.join(svg_el(e) for e in scene())
    t='<text x="500" y="610" font-family="Georgia,serif" font-size="112" font-weight="500" letter-spacing="-1.5" text-anchor="middle" fill="#E8EDF2">CareDesk</text>' if text else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">{svg_defs()}<g filter="none">{body}</g>{t}</svg>'
def vd_el(e,ind):
    if isinstance(e,tuple):
        _,ang,px,py,ch=e
        return f'{ind}<group android:rotation="{ang}" android:pivotX="{px}" android:pivotY="{py}">\n'+''.join(vd_el(c,ind+'  ') for c in ch)+f'{ind}</group>\n'
    attrs=f'android:pathData="{e["d"]}"'
    if e['stroke'] and not e['stroke'].startswith('g:'): attrs+=f' android:strokeColor="{e["stroke"]}"'
    if e['stroke']: attrs+=f' android:strokeWidth="{e["sw"]}" android:strokeLineCap="round" android:strokeLineJoin="round"'
    if e['fill'] and not e['fill'].startswith('g:'): attrs+=f' android:fillColor="{e["fill"]}"'
    if e['op']: attrs+=f' android:fillAlpha="{e["op"]}"'
    inner=''
    for key,attr in ((e['fill'],'fillColor'),(e['stroke'],'strokeColor')):
        if key and key.startswith('g:'):
            x1,y1,x2,y2,st=G[key[2:]]
            inner+=f'{ind}  <aapt:attr name="android:{attr}"><gradient android:type="linear" android:startX="{x1}" android:startY="{y1}" android:endX="{x2}" android:endY="{y2}">{stops_xml(st)}</gradient></aapt:attr>\n'
    if inner: return f'{ind}<path {attrs}>\n{inner}{ind}</path>\n'
    return f'{ind}<path {attrs}/>\n'
def vd(elems,w=108,vp=108,scale=S,tx=TX,ty=TY):
    body=''.join(vd_el(e,'    ') for e in elems)
    return (f'<vector xmlns:android="http://schemas.android.com/apk/res/android" xmlns:aapt="http://schemas.android.com/aapt"\n    android:width="{w}dp" android:height="{w}dp" android:viewportWidth="{vp}" android:viewportHeight="{vp}">\n'
            f'  <group android:scaleX="{scale}" android:scaleY="{scale}" android:translateX="{tx:.3f}" android:translateY="{ty:.3f}">\n{body}  </group>\n</vector>\n')
if __name__=='__main__':
    out=sys.argv[1]
    open(f'{out}/icon.svg','w').write(svg_full())
    open(f'{out}/ic_launcher_fg.xml','w').write(vd(scene()))
    mono=[e for e in mono_scene() if not (isinstance(e,dict) and e['sw']==0 and e['stroke'])]
    open(f'{out}/ic_launcher_mono.xml','w').write(vd(mono))
    # preview: adaptive icon on a rounded mask, and the artwork on dark
    a=f'<svg xmlns="http://www.w3.org/2000/svg" width="432" height="432" viewBox="0 0 108 108">{svg_defs()}<defs><clipPath id="m"><circle cx="54" cy="54" r="54"/></clipPath></defs><g clip-path="url(#m)"><rect width="108" height="108" fill="#E8EDF2"/><g transform="translate({TX:.3f} {TY:.3f}) scale({S})">{"".join(svg_el(e) for e in scene())}</g></g></svg>'
    open(f'{out}/preview_icon.svg','w').write(a)
