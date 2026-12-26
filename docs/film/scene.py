import bpy, math, sys, random
from mathutils import Vector
import uharfbuzz as hb
from fontTools.ttLib import TTFont
FONT=sys.argv[1] if len(sys.argv)>1 else None
random.seed(4)
FPS=30; SEG=44; N=5; END=300
s=bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
col=s.collection
def hexc(h):
    v=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4 for c in v)+(1,)
def mat(name,h,rough=.5,metal=0,emit=0,coat=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=hexc(h); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if coat: b.inputs['Coat Weight'].default_value=coat
    if emit: b.inputs['Emission Color'].default_value=hexc(h); b.inputs['Emission Strength'].default_value=emit
    return m
GOLD=mat('gold','#e8b552',.24,1,.07); TX=mat('tx','#e8b552',.3,1,.32); CREAM=mat('cream','#fbe8bd',.6); WALL=mat('wall','#2a3f8f',.62); TRIM=mat('trim','#3a55b4',.42)
FLOOR=mat('floor','#111a3f',.2,0,0,.3); GLOW=mat('glow','#ffd98a',.5,0,6); STAR=mat('star','#fff1cf',.5,0,9); PAPER=mat('paper','#fff7e6',.7); INK=mat('ink','#24408e',.6)
def add(o,m=None,parent=None):
    col.objects.link(o)
    if m: o.data.materials.append(m)
    if parent: o.parent=parent
    return o
def mesh(op,m,smooth=True,**k):
    op(**k); o=bpy.context.object; o.data.materials.append(m)
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=.7)
    return o
P=bpy.ops.mesh
def curve(name,loops,depth,m,bevel=0,res=2):
    """مضلعات في مستوى XZ تُبثق على Y"""
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=depth/2; c.bevel_depth=bevel; c.bevel_resolution=res
    for L in loops:
        sp=c.splines.new('POLY'); sp.points.add(len(L)-1)
        for p,(x,y) in zip(sp.points,L): p.co=(x,y,0,1)
        sp.use_cyclic_u=True
    o=add(bpy.data.objects.new(name,c),m); o.rotation_euler=(math.pi/2,0,0); return o
def arch(w,h,n=28,x=0,z0=0):
    r=w/2; return [(x-r,z0),(x+r,z0)]+[(x+r*math.cos(a),z0+h+r*math.sin(a)) for a in [math.pi*i/n for i in range(n+1)]]
def key(o,path,f,v,idx=-1):
    if idx>=0: getattr(o,path)[idx]=v
    else: setattr(o,path,v)
    o.keyframe_insert(path,frame=f,index=idx)
# أسماء التطبيقات
def text(txt,size,depth,m):
    blob=hb.Blob.from_file_path(FONT); face=hb.Face(blob); font=hb.Font(face); buf=hb.Buffer(); buf.add_str(txt); buf.guess_segment_properties(); hb.shape(font,buf)
    loops=[]; X=0; u=face.upem
    for i,p in zip(buf.glyph_infos,buf.glyph_positions):
        cur=[]; ox=X+p.x_offset; oy=p.y_offset; st={'c':None}
        def T(x,y): return ((ox+x)/u*size,(oy+y)/u*size)
        def mv(x,y,d=None): cur.clear(); cur.append(T(x,y)); st['c']=(x,y)
        def ln(x,y,d=None): cur.append(T(x,y)); st['c']=(x,y)
        def qd(a,b,x,y,d=None):
            q=st['c']
            for k in range(1,9): t=k/8; cur.append(T((1-t)**2*q[0]+2*t*(1-t)*a+t*t*x,(1-t)**2*q[1]+2*t*(1-t)*b+t*t*y))
            st['c']=(x,y)
        def cb(a,b,c,e,x,y,d=None):
            q=st['c']
            for k in range(1,11): t=k/10; w=1-t; cur.append(T(w**3*q[0]+3*w*w*t*a+3*w*t*t*c+t**3*x,w**3*q[1]+3*w*w*t*b+3*w*t*t*e+t**3*y))
            st['c']=(x,y)
        def cl(d=None):
            L=[cur[0]]
            for q in cur[1:]:
                if abs(q[0]-L[-1][0])+abs(q[1]-L[-1][1])>1e-5: L.append(q)
            if abs(L[0][0]-L[-1][0])+abs(L[0][1]-L[-1][1])<1e-5: L.pop()
            if len(L)>2: loops.append(L)
        F=hb.DrawFuncs(); F.set_move_to_func(mv); F.set_line_to_func(ln); F.set_quadratic_to_func(qd); F.set_cubic_to_func(cb); F.set_close_path_func(cl)
        font.draw_glyph(i.codepoint,F); X+=p.x_advance
    import pathops
    pp=pathops.Path(); pen=pp.getPen()
    for L in loops:
        pen.moveTo((L[0][0]*1000,L[0][1]*1000)); [pen.lineTo((q[0]*1000,q[1]*1000)) for q in L[1:]]; pen.closePath()
    pp.simplify(fix_winding=True,keep_starting_points=False); loops=[]
    for c in pp.contours:
        L=[]
        for v,pts in c.segments:
            if v in('moveTo','lineTo') : L.append((pts[-1][0]/1000,pts[-1][1]/1000))
            elif pts: L+= [(q[0]/1000,q[1]/1000) for q in pts]
        if len(L)>2 and abs(L[0][0]-L[-1][0])+abs(L[0][1]-L[-1][1])<1e-6: L.pop()
        if len(L)>2: loops.append(L)
    xs=[q[0] for L in loops for q in L]; mid=(min(xs)+max(xs))/2
    return curve('t',[[(x-mid,y) for x,y in L] for L in loops],depth,m,.004,1)
XS=[6.4,3.2,0,-3.2,-6.4]
APPS=[('خِزانة','#0f5a44','#1c7a5e'),('ذُرى','#1d2a66','#31428f'),('مِحوَر','#4a2f86','#6b4bb8'),('كُرّاس','#22357c','#3f5cc0'),('رُكبة','#2f5bff','#4f7bff')]
DW,DH=2.0,1.75
# الجدار: فتحات الأبواب ثقوب في منحنى واحد
W=[(-60,0),(60,0),(60,4.15),(-60,4.15)]
wall=curve('wall',[W]+[arch(DW,DH,x=x,z0=.001) for x in XS],.5,WALL); wall.location=(0,.25,0)
curve('cornice',[[(-60,4.05),(60,4.05),(60,4.3),(-60,4.3)]],.8,TRIM,.02).location=(0,.2,0)
curve('line',[[(-60,3.95),(60,3.95),(60,3.985),(-60,3.985)]],.06,GOLD).location=(0,-.02,0)
k=-60
teeth=[]
while k<60: teeth.append([(k+x,4.3+z) for x,z in arch(.42,.16,10)]); k+=.8
curve('teeth',teeth,.3,TRIM,.01).location=(0,.2,0)
fl=mesh(P.primitive_plane_add,FLOOR,False,size=1,location=(0,-20,0)); fl.scale=(140,46,1)
st=mesh(P.primitive_cube_add,TRIM,False,size=1,location=(0,-.45,.04)); st.scale=(120,1.1,.08)
RC=bpy.data.collections.new('no-floor'); RC.objects.link(fl); RC.collection_objects[0].light_linking.link_state='EXCLUDE'
def niche(x,h):
    m=mat('n'+h,h,.7); D=2.3
    pts=arch(2.5,1.7,24,z0=.012); v=[]; f=[]
    for y in (.5,D): v+=[(x+a,y,b) for a,b in pts]
    n=len(pts)
    for i in range(n): j=(i+1)%n; f.append((i,j,j+n,i+n))
    f.append(tuple(range(n,2*n)))
    me=bpy.data.meshes.new('n'); me.from_pydata(v,[],f); add(bpy.data.objects.new('n',me),m)
def lit(x,f0,f1,e,c=(1,.78,.46),loc=(0,.95,2.25),size=.5):
    L=bpy.data.lights.new('l','AREA'); L.color=c; L.size=size; o=bpy.data.objects.new('l',L); col.objects.link(o); o.location=(x+loc[0],loc[1],loc[2])
    o.rotation_euler=(-.25,0,0)
    o.light_linking.receiver_collection=RC; L.energy=0; L.keyframe_insert('energy',frame=f0); L.energy=e; L.keyframe_insert('energy',frame=f1); return o
def ease(o):
    pass
def door(x,h,h2,f0):
    m=mat('d'+h,h,.38,0,0,.35); m2=mat('p'+h2,h2,.4,0,0,.3)
    for sgn in (-1,1):
        piv=bpy.data.objects.new('h',None); col.objects.link(piv); piv.location=(x+sgn*DW/2,.02,0)
        r=DW/2-.012; a=[math.pi/2*i/16 for i in range(17)]
        L=[(0,.03),(r,.03)]+[] 
        # نصف قوس: المفصلة عند الصفر والحافة الوسطى عند r
        L=[(0,.03),(-sgn*r,.03)]+[(-sgn*(r-r*math.sin(t)),DH+r*math.cos(t)) for t in a]
        leaf=curve('leaf',[L],.08,m,.006); leaf.parent=piv
        q=.16; w=r-2*q
        R=[(-sgn*q,.28),(-sgn*(q+w),.28),(-sgn*(q+w),DH-.05),(-sgn*q,DH-.05)]
        R2=[(-sgn*(q+.02),.30),(-sgn*(q+w-.02),.30),(-sgn*(q+w-.02),DH-.07),(-sgn*(q+.02),DH-.07)]
        for side in (-.045,.045):
            fr=curve('fr',[R,R2],.02,GOLD); fr.parent=piv; fr.location=(0,side,0)
            pn=curve('pn',[R2],.012,m2); pn.parent=piv; pn.location=(0,side,0)
        kn=mesh(P.primitive_uv_sphere_add,GOLD,radius=.045,location=(-sgn*(r-.07),-.09,1.05)); kn.parent=piv
        key(piv,'rotation_euler',f0,0,2); key(piv,'rotation_euler',f0+34,sgn*math.radians(112),2)
def frame(x):
    o=arch(DW+.36,DH,x=x); i=arch(DW+.02,DH,x=x)
    curve('fr',[o,i],.22,TRIM,.012).location=(0,-.06,0)
    o=arch(DW+.1,DH,x=x); curve('fg',[o,i],.26,GOLD).location=(0,-.06,0)
def pop(o,f,d=14,sc=None):
    sc=sc or tuple(o.scale); key(o,'scale',f,(.001,)*3); key(o,'scale',f+d,tuple(1.08*c for c in sc)); key(o,'scale',f+d+6,sc)
def ped(x,h):
    m=mat('ped','#fbe8bd',.5); o=mesh(P.primitive_cylinder_add,m,vertices=64,radius=.62,depth=.34,location=(x,1.25,.17)); b=o.modifiers.new('b','BEVEL'); b.width=.03; b.segments=3
    t=mesh(P.primitive_torus_add,GOLD,major_radius=.63,minor_radius=.018,major_segments=64,location=(x,1.25,.34))
def khizana(x,f):
    hs=[4,8,13,6,3]; pos=[(-.42,0),(-.17,.12),(.1,.02),(.36,.14),(.3,-.27)]
    for a,(h,(px,py)) in enumerate(zip(hs,pos)):
        for i in range(h):
            c=mesh(P.primitive_cylinder_add,GOLD,vertices=40,radius=.135,depth=.05,location=(x+px+random.uniform(-.008,.008),1.2+py+random.uniform(-.008,.008),.375+i*.056))
            b=c.modifiers.new('b','BEVEL'); b.width=.009; b.segments=2
            z=c.location.z; t=f+a*2+i; key(c,'location',t,z+1.9,2); key(c,'location',t+10,z,2); key(c,'scale',t-1,(0,0,0)); key(c,'scale',t,(1,1,1))
    c=mesh(P.primitive_cylinder_add,GOLD,vertices=64,radius=.27,depth=.07,location=(x+.1,1.22,1.62),rotation=(math.pi/2,0,0)); b=c.modifiers.new('b','BEVEL'); b.width=.015;b.segments=3
    c.rotation_mode='XYZ'; pop(c,f+30,10); key(c,'rotation_euler',f+30,-1.2,2); key(c,'rotation_euler',END,9,2)
def star8(x,y,z,r,m,d=.05):
    L=[(math.cos(math.pi/8*i)*(r if i%2==0 else r*.62),math.sin(math.pi/8*i)*(r if i%2==0 else r*.62)) for i in range(16)]
    o=curve('s',[L],d,m,.006); o.location=(x,y,z); return o
def dhura(x,f):
    ms=[mat('m1','#3b4fa8',.55),mat('m2','#5670cf',.5),mat('m3','#2b3b86',.6)]
    for i,(px,py,r,h) in enumerate([(-.27,.2,.38,.95),(.3,.12,.34,.72),(.02,-.02,.44,1.3)]):
        c=mesh(P.primitive_cone_add,ms[i],False,vertices=6,radius1=r,radius2=0,depth=h,location=(x+px,1.25+py,.34+h/2)); 
        t=mesh(P.primitive_cone_add,PAPER,False,vertices=6,radius1=r*.31,radius2=0,depth=h*.31,location=(x+px,1.25+py-.002,.345+h*.845)); t.scale=(1.03,1.03,1.02)
        for q in (c,t): 
            z=q.location.z; key(q,'location',f+i*5,z-1.9,2); key(q,'location',f+18+i*5,z,2)
    S=star8(x+.02,1.2,1.98,.17,GLOW); pop(S,f+22); key(S,'rotation_euler',f+30,0,1); key(S,'rotation_euler',END,5,1)
    for i in range(6):   # درب مضيء إلى القمة
        a=-1.25+i*.33; rr=.44*(1-i/7.2); b=mesh(P.primitive_uv_sphere_add,GLOW,radius=.024,location=(x+.02+rr*math.sin(a),1.23-rr*math.cos(a)*.98,.42+i*.18)); pop(b,f+12+i*2,6)
def mihwer(x,f):
    c=mesh(P.primitive_uv_sphere_add,GLOW,segments=48,ring_count=24,radius=.17,location=(x,1.2,1.25)); pop(c,f)
    pm=[mat('r1','#a78bfa',.25,.6),GOLD,mat('r3','#d9ccff',.3,.4)]
    for i,r in enumerate((.34,.5,.66)):
        t=mesh(P.primitive_torus_add,pm[i],major_radius=r,minor_radius=.019,major_segments=96,minor_segments=12,location=(x,1.2,1.25)); pop(t,f+4+i*4)
        key(t,'rotation_euler',f,(1.2+i*.5,.3*i,i*1.1)); key(t,'rotation_euler',END,(1.2+i*.5+(4-i)*(END-f)/100,.3*i+1.4*(END-f)/100,i*1.1))
        e=bpy.data.objects.new('e',None); col.objects.link(e); b=mesh(P.primitive_uv_sphere_add,PAPER,radius=.052,location=(r,0,0)); b.parent=t
    for i in range(3):
        pass
def kurras(x,f):
    piv=bpy.data.objects.new('b',None); col.objects.link(piv); piv.location=(x,1.12,.98); piv.rotation_euler=(math.radians(62),0,0)
    cov=mat('cov','#d5ad5b',.5)
    for sg in (-1,1):
        h=bpy.data.objects.new('h',None); col.objects.link(h); h.parent=piv
        for j,(m,w,t,z) in enumerate(((cov,.62,.03,-.035),(PAPER,.58,.05,.005))):
            b=mesh(P.primitive_cube_add,m,False,size=1,location=(sg*w/2,0,z)); b.scale=(w,.92-j*.05,t); b.parent=h
        for i in range(6):
            l=mesh(P.primitive_cube_add,INK,False,size=1,location=(sg*.29,.31-i*.12,.034)); wd=.42 if i%3 else .3; l.scale=(wd,.018,.004); l.parent=h
            t0=f+26+(0 if sg>0 else 24)+i*4; key(l,'scale',t0,.0001,0); key(l,'scale',t0+4,wd,0); key(l,'location',t0,sg*.29+.21,0); key(l,'location',t0+4,sg*.29+.21-wd/2,0)
        key(h,'rotation_euler',f,-sg*math.radians(86),1); key(h,'rotation_euler',f+24,-sg*math.radians(9),1)
    pn=bpy.data.objects.new('pen',None); col.objects.link(pn); pn.parent=piv
    a=mesh(P.primitive_cylinder_add,mat('pc','#4f7bff',.35),vertices=6,radius=.03,depth=.5,location=(0,0,.36)); b=mesh(P.primitive_cone_add,CREAM,vertices=6,radius1=.03,radius2=.003,depth=.1,location=(0,0,.06),rotation=(math.pi,0,0))
    a.parent=pn;b.parent=pn; pn.rotation_euler=(-.5,.55,0); pop(pn,f+16,8,(1,1,1))
    for sg,off in ((1,0),(-1,24)):
        for i in range(6):
            t0=f+26+off+i*4; key(pn,'location',t0,(sg*.29+.2,.31-i*.12,.04)); key(pn,'location',t0+3,(sg*.29-.2,.31-i*.12,.04))
    piv.rotation_euler[2]=0
def rukhba(x,f):
    sm=mat('st','#eaf0ff',.45); top=[]
    for i in range(5):
        h=.2+i*.22; c=mesh(P.primitive_cube_add,sm,False,size=1,location=(x-.44+i*.22,1.25,.34+h/2)); c.scale=(.212,.5,h); b=c.modifiers.new('b','BEVEL'); b.width=.015; b.segments=2
        z=c.location.z; key(c,'location',f+i*4,z-1.8,2); key(c,'location',f+14+i*4,z,2); top.append((x-.44+i*.22,.34+h))
        e=mesh(P.primitive_cube_add,GLOW,False,size=1,location=(x-.44+i*.22,.995,.34+h-.02)); e.scale=(.19,.012,.012); pop(e,f+34+i*9,4)
    b=mesh(P.primitive_uv_sphere_add,mat('ball','#ff9d5c',.35,0,.6),segments=48,ring_count=24,radius=.1,location=(0,0,0)); t=f+26; pop(b,t-6,6,(1,1,1))
    for i,(bx,bz) in enumerate(top):
        key(b,'location',t+i*9,(bx,1.2,bz+.1))
        if i<4: key(b,'location',t+i*9+5,(bx+.12,1.2,bz+.52))
    key(b,'location',END,(top[-1][0],1.2,top[-1][1]+.1))
BUILD=[khizana,dhura,mihwer,kurras,rukhba]
for i,(x,(nm,h,h2)) in enumerate(zip(XS,APPS)):
    f=1+i*SEG; f0=max(4,f-10) if i else 6
    niche(x,h2); frame(x); door(x,h,h2,f0); ped(x,h)
    lit(x,f0+2,f0+26,46); lit(x,f0+2,f0+30,30,(1,.82,.6),(0,.62,2.5),1.1).rotation_euler=(math.radians(38),0,0)
    BUILD[i](x,f0+12)
    t=text(nm,.5,.06,TX); t.location=(x,-.05,3.2)
# سماء من الغسق إلى الفجر
w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear()
tc=nt.nodes.new('ShaderNodeTexCoord'); sx=nt.nodes.new('ShaderNodeSeparateXYZ'); out=nt.nodes.new('ShaderNodeOutputWorld'); bg=nt.nodes.new('ShaderNodeBackground'); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'
nt.links.new(tc.outputs['Generated'],sx.inputs[0])
def ramp(cs):
    r=nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(sx.outputs[2],r.inputs[0]); e=r.color_ramp.elements
    e[0].position,e[0].color=cs[0][0],hexc(cs[0][1]); e[1].position,e[1].color=cs[-1][0],hexc(cs[-1][1])
    for p,h in cs[1:-1]: q=e.new(p); q.color=hexc(h)
    return r
r1=ramp([(0,'#2a3d8c'),(.18,'#1a2a6c'),(.6,'#080f2c')]); r2=ramp([(0,'#ffcf96'),(.1,'#f0a58c'),(.26,'#7f86d6'),(.7,'#24408e')])
ci=[i for i in mx.inputs if i.type=='RGBA']; nt.links.new(r1.outputs[0],ci[0]); nt.links.new(r2.outputs[0],ci[1])
nt.links.new([o for o in mx.outputs if o.type=='RGBA'][0],bg.inputs[0]); nt.links.new(bg.outputs[0],out.inputs[0])
fac=mx.inputs[0]; fac.default_value=0; fac.keyframe_insert('default_value',frame=SEG*5-10); fac.default_value=1; fac.keyframe_insert('default_value',frame=END)
bg.inputs[1].default_value=1.15
for i in range(150):
    a=random.uniform(-1.1,1.1); e=random.uniform(.1,.75); R=60; o=mesh(P.primitive_ico_sphere_add,STAR,subdivisions=1,radius=random.uniform(.03,.085),location=(R*math.sin(a),R*math.cos(a)*math.cos(e),R*math.sin(e)))
    key(o,'scale',SEG*5,(1,1,1)); key(o,'scale',END-20,(0,0,0))
K=bpy.data.lights.new('k','AREA'); K.energy=900; K.size=9; K.color=(.62,.74,1); ko=bpy.data.objects.new('k',K); col.objects.link(ko); ko.location=(-7,-11,9); ko.rotation_euler=(Vector((0,0,1.5))-ko.location).to_track_quat('-Z','Y').to_euler()
key(K,'energy',SEG*5-10,900); key(K,'energy',END,1200)
# الكاميرا
cam=bpy.data.cameras.new('c'); cam.lens=33; co=bpy.data.objects.new('c',cam); col.objects.link(co); s.camera=co
tg=bpy.data.objects.new('t',None); col.objects.link(tg); con=co.constraints.new('TRACK_TO'); con.target=tg
for i,x in enumerate(XS):
    f=1+i*SEG
    a=f+(8 if i else 0); b=f+SEG-14
    key(co,'location',a,(x+.5,-6.5,1.8)); key(co,'location',b,(x+.05,-6.0,1.75)); key(tg,'location',a,(x+.12,.3,1.86)); key(tg,'location',b,(x-.05,.3,1.84))
key(co,'location',END-14,(0,-15.3,2.25)); key(co,'location',END,(0,-15.7,2.28)); key(tg,'location',END-14,(0,0,2.45)); key(tg,'location',END,(0,0,2.45))
s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=12; c.use_adaptive_sampling=True; c.adaptive_threshold=.1; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'
c.max_bounces=3; c.diffuse_bounces=2; c.glossy_bounces=2; c.denoising_prefilter='FAST'; c.transmission_bounces=0; c.sample_clamp_indirect=4; c.caustics_reflective=False; c.caustics_refractive=False; c.blur_glossy=1
s.render.use_persistent_data=True; s.render.threads_mode='AUTO'; s.render.fps=FPS; s.frame_start=1; s.frame_end=END; s.render.use_motion_blur=False
s.render.resolution_x=1280; s.render.resolution_y=720; s.view_settings.view_transform='AgX'
try: s.view_settings.look='AgX - Medium High Contrast'
except Exception as e: print(e)
s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=95; s.render.resolution_percentage=75
bpy.ops.wm.save_as_mainfile(filepath='/home/claude/film/sarh.blend')
