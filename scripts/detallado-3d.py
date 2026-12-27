"""Escena 3D de "Así es un detallado" (publico-estatico/detallado.mp4). Se renderiza con Blender (Cycles).

  pip install bpy fonttools numpy
  git clone --depth 1 https://github.com/KhronosGroup/glTF-Sample-Assets kh   # carro "Car Concept", CC BY 4.0
  W=800 SPP=10 OUT=f python scripts/detallado-3d.py 0 336 2                   # 168 cuadros, ~1 h sin tarjeta de video
Luego se unen con ffmpeg (12 cuadros por segundo, interpolados a 24). Los tiempos de `T` se usan en src/publico/detallado.ts.
"""
import bpy,math,random,sys,time,os,bmesh
from mathutils import Vector,Matrix,Euler
random.seed(5)
FPS=24; DUR=14.0; N=int(FPS*DUR)
# Tiempos (s)
T=dict(abre=(.3,1.3),sale=(1.1,2.5),asp=(2.7,5.0),entra=(5.1,6.4),cierra=(6.3,7.2),espuma=(7.3,9.0),agua=(9.3,11.0),luz=(11.2,13.4))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="kh/Models/CarConcept/glTF/CarConcept.gltf")
D=bpy.data; S=bpy.context.scene
def hexa(h): 
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
def link(o): S.collection.objects.link(o); return o
def key(o,path,t,v,idx=-1):
    setattr(o,path,v); o.keyframe_insert(path,frame=t*FPS)
# ── Materiales ──
class NT:
    def __init__(s,m): m.use_nodes=True; s.t=m.node_tree; s.t.nodes.clear()
    def n(s,k,**kw):
        q=s.t.nodes.new(k)
        for a,v in kw.items():
            if a.startswith('_'): setattr(q,a[1:],v)
            else: q.inputs[a.replace('0',' ') if a.replace('0',' ') in q.inputs else a].default_value=v
        return q
    def l(s,a,b): s.t.links.new(a,b)
    def math(s,op,a,b=None,c=None,clamp=False):
        q=s.t.nodes.new('ShaderNodeMath'); q.operation=op; q.use_clamp=clamp
        for i,v in enumerate((a,b,c)):
            if v is None: continue
            if hasattr(v,'links') or hasattr(v,'node'): s.t.links.new(v,q.inputs[i])
            else: q.inputs[i].default_value=v
        return q.outputs[0]
    def smooth(s,v,a,b): 
        q=s.t.nodes.new('ShaderNodeMapRange'); q.interpolation_type='SMOOTHSTEP'; s.t.links.new(v,q.inputs['Value']); q.inputs['From Min'].default_value=a; q.inputs['From Max'].default_value=b; return q.outputs[0]
def anim(sock,ks,lin=False):
    for t,v in ks: sock.default_value=v; sock.keyframe_insert('default_value',frame=t*FPS)
Y0,Y1=-2.9,2.5
def barrido(nt,ks,ruido=.35,ancho=.25):
    """1 donde ya pasó el barrido (de la trompa hacia atrás), con borde irregular"""
    g=nt.n('ShaderNodeNewGeometry'); x=nt.n('ShaderNodeSeparateXYZ'); nt.l(g.outputs['Position'],x.inputs[0])
    no=nt.n('ShaderNodeTexNoise',Scale=3.0,Detail=5.0); nt.l(g.outputs['Position'],no.inputs['Vector'])
    y=nt.math('ADD',x.outputs[1],nt.math('MULTIPLY',nt.math('SUBTRACT',no.outputs[0],.5),ruido*2)); y=nt.math('ADD',y,nt.math('MULTIPLY',x.outputs[2],.25))
    v=nt.n('ShaderNodeValue'); anim(v.outputs[0],ks)
    return nt.smooth(nt.math('SUBTRACT',v.outputs[0],y),0,ancho)
def sucio(m,base,coat=1.0,rough=.28,metal=.0,flake=True,interior=False,tex=None):
    nt=NT(m); out=nt.n('ShaderNodeOutputMaterial')
    p=nt.n('ShaderNodeBsdfPrincipled'); p.inputs['Base Color'].default_value=base; p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough
    p.inputs['Coat Weight'].default_value=coat; p.inputs['Coat Roughness'].default_value=.02
    if flake:
        vo=nt.n('ShaderNodeTexVoronoi',Scale=900.0); g=nt.n('ShaderNodeTexCoord'); nt.l(g.outputs['Object'],vo.inputs['Vector'])
        b=nt.n('ShaderNodeBump',Strength=.12,Distance=.001); nt.l(vo.outputs['Color'],b.inputs['Height']); nt.l(b.outputs[0],p.inputs['Normal'])
    # Lodo: más abajo y detrás de las llantas, con salpicaduras
    g=nt.n('ShaderNodeNewGeometry'); x=nt.n('ShaderNodeSeparateXYZ'); nt.l(g.outputs['Position'],x.inputs[0])
    n1=nt.n('ShaderNodeTexNoise',Scale=2.6,Detail=9.0,Roughness=.68); nt.l(g.outputs['Position'],n1.inputs['Vector'])
    n2=nt.n('ShaderNodeTexNoise',Scale=26.0,Detail=6.0,Roughness=.6); nt.l(g.outputs['Position'],n2.inputs['Vector'])
    alt=nt.math('MULTIPLY',x.outputs[2],-.62 if not interior else -.1)
    s=nt.math('ADD',nt.math('ADD',nt.math('MULTIPLY',n1.outputs[0],1.35),alt),nt.math('MULTIPLY',n2.outputs[0],.42))
    grueso=nt.smooth(s,.50,.72); polvo=nt.math('MULTIPLY',nt.smooth(s,.2,.9),.5)
    cant=nt.math('MAXIMUM',grueso,polvo)
    limpio=barrido(nt,[(0,Y0),(T['agua'][0],Y0),(T['agua'][1],Y1)]) 
    cant=nt.math('MULTIPLY',cant,nt.math('SUBTRACT',1.0,limpio))
    d=nt.n('ShaderNodeBsdfPrincipled',Roughness=.92); cr=nt.n('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=hexa('#5b4029'); cr.color_ramp.elements[1].color=hexa('#a98a63'); nt.l(n2.outputs[0],cr.inputs[0]); nt.l(cr.outputs[0],d.inputs['Base Color'])
    bm=nt.n('ShaderNodeBump',Strength=.7,Distance=.02); nt.l(s,bm.inputs['Height']); nt.l(bm.outputs[0],d.inputs['Normal'])
    mx=nt.n('ShaderNodeMixShader'); nt.l(cant,mx.inputs[0]); nt.l(p.outputs[0],mx.inputs[1]); nt.l(d.outputs[0],mx.inputs[2]); nt.l(mx.outputs[0],out.inputs[0])
for m in list(D.materials):
    if m.name.startswith('Paint 1'): sucio(m,hexa('#1467ad'),metal=.35,rough=.34)
    elif m.name.startswith('Paint 2'): sucio(m,hexa('#0c0d10'),metal=.2,rough=.25,flake=False)
def simple(name,**k):
    m=D.materials.new(name) if name not in D.materials else D.materials[name]; nt=NT(m); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled')
    for a,v in k.items(): p.inputs[a.replace('_',' ')].default_value=v
    nt.l(p.outputs[0],o.inputs[0]); return m
simple('Tireside',Base_Color=hexa('#141416'),Roughness=.75)
for g in ('Glass',): simple(g,Base_Color=hexa('#9fb8c4'),Roughness=.0,Transmission_Weight=1.0,IOR=1.05,Alpha=1.0,Coat_Weight=.6,Coat_Roughness=.0)
lic=D.materials.get('License')
if lic:
    nt=NT(lic); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled',Base0Color=(1,1,1,1)); nt.l(p.outputs[0],o.inputs[0])
if 'InteriorSteeringEmblem' in D.objects: D.objects['InteriorSteeringEmblem'].hide_render=True
# Asientos: polvo que se va con la aspiradora
def tela(name,col):
    m=D.materials.new(name); nt=NT(m); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled',Roughness=.55); p.inputs['Sheen Weight'].default_value=.3
    c=nt.n('ShaderNodeTexCoord'); no=nt.n('ShaderNodeTexNoise',Scale=7.0,Detail=9.0,Roughness=.7); nt.l(c.outputs['Object'],no.inputs['Vector'])
    pol=nt.smooth(no.outputs[0],.36,.60); v=nt.n('ShaderNodeValue'); anim(v.outputs[0],[(0,1.0),(T['asp'][0]+.2,1.0),(T['asp'][1]-.2,0.0)])
    f=nt.math('MULTIPLY',nt.math('MULTIPLY',pol,v.outputs[0]),.85)
    mix=nt.n('ShaderNodeMix',_data_type='RGBA'); nt.l(f,mix.inputs[0]); mix.inputs[6].default_value=col; mix.inputs[7].default_value=hexa('#b39770'); nt.l(mix.outputs[2],p.inputs['Base Color'])
    br=nt.n('ShaderNodeTexBrick',Scale=16.0); b=nt.n('ShaderNodeTexNoise',Scale=220.0); nt.l(c.outputs['Object'],b.inputs['Vector']); bu=nt.n('ShaderNodeBump',Strength=.25,Distance=.004); nt.l(b.outputs[0],bu.inputs['Height']); nt.l(bu.outputs[0],p.inputs['Normal']); nt.l(p.outputs[0],o.inputs[0]); return m
TA,TB=tela('TelaA',hexa('#d9dde1')),tela('TelaB',hexa('#23262b'))
for o in D.objects:
    if o.type=='MESH' and ('Interior 3' in ' '.join(m.name for m in o.data.materials)): o.data.materials.clear(); o.data.materials.append(TA)
# ── Separar el asiento izquierdo ──
asiento=link(D.objects.new('Asiento',None)); partes=[]
for n in ('InteriorSeatsColor1','InteriorSeatsColor2','InteriorSeatsFrame1','InteriorSeatsFrame2'):
    o=D.objects[n]; Mw=o.matrix_world.copy(); bm=bmesh.new(); bm.from_mesh(o.data); bm.transform(Mw)
    vis=set(); saca=set()
    for v in bm.verts:
        if v in vis: continue
        st=[v]; vis.add(v); g=[]
        while st:
            u=st.pop(); g.append(u)
            for e in u.link_edges:
                w=e.other_vert(u)
                if w not in vis: vis.add(w); st.append(w)
        cx=sum(q.co.x for q in g)/len(g); cy=sum(q.co.y for q in g)/len(g)
        if cx>.28 and -.55<cy<.62: saca.update(g)
    b2=bm.copy(); idx={v.index for v in saca}; bm.verts.index_update(); b2.verts.index_update(); idx={v.index for v in saca}
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index in idx],context='VERTS'); bmesh.ops.delete(b2,geom=[v for v in b2.verts if v.index not in idx],context='VERTS')
    me=D.meshes.new(n+'_L'); b2.to_mesh(me); 
    for m in o.data.materials: me.materials.append(m)
    bm.transform(Mw.inverted()); bm.to_mesh(o.data)
    q=link(D.objects.new(n+'_L',me)); partes.append(q)
    mat=TA if 'Color1' in n else TB if 'Color2' in n else None
    if mat: 
        for ob in (q,o): ob.data.materials.clear(); ob.data.materials.append(mat)
C0=Vector((.52,.05,.0)); asiento.location=C0; bpy.context.view_layer.update()
for q in partes: q.parent=asiento; q.matrix_parent_inverse=asiento.matrix_world.inverted()
PISO=Vector((2.35,-.35,-.1))
asiento.rotation_mode='XYZ'
for t,l,r in ((0,C0,0),(T['sale'][0],C0,0),(T['sale'][0]+.55,C0+Vector((.75,-.05,.32)),.0),(T['sale'][1],PISO,.62),(T['entra'][0],PISO,.62),(T['entra'][0]+.7,C0+Vector((.75,-.05,.32)),0),(T['entra'][1],C0,0)):
    key(asiento,'location',t,l); key(asiento,'rotation_euler',t,Euler((0,0,r)))
# ── Puerta: gira en la bisagra de adelante y sube un poco ──
d=D.objects['BodyDoorLColor1']; d.rotation_mode='XYZ'; e0=d.rotation_euler.copy(); M0=d.matrix_world.copy()
piv=link(D.objects.new('Bisagra',None)); piv.location=(1.0,-.93,.55); bpy.context.view_layer.update(); d.parent=piv; d.matrix_parent_inverse=Matrix(); d.matrix_basis=piv.matrix_world.inverted()@M0
piv.rotation_mode='XYZ'
for t,a in ((0,0),(T['abre'][0],0),(T['abre'][1],1),(T['cierra'][0],1),(T['cierra'][1],0)): key(piv,'rotation_euler',t,Euler((-math.radians(24)*a,0,math.radians(56)*a)))
print('PUERTA',M0)
for w in ('WheelFrontL','WheelFrontR'):
    o=D.objects[w]; o.rotation_mode='XYZ'; o.rotation_euler=(0,0,0) if abs(o.rotation_euler.z)<1 else (0,0,math.pi)
# ── Espuma: cáscara desplazada sobre la carrocería ──
esp=D.materials.new('Espuma'); nt=NT(esp); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled',Roughness=.5); p.inputs['Base Color'].default_value=(.93,.96,.98,1); p.inputs['Subsurface Weight'].default_value=.0
g=nt.n('ShaderNodeNewGeometry'); bu=nt.n('ShaderNodeTexVoronoi',Scale=55.0); nt.l(g.outputs['Position'],bu.inputs['Vector']); b=nt.n('ShaderNodeBump',Strength=.55,Distance=.012); nt.l(bu.outputs[0],b.inputs['Height']); b.invert=True; nt.l(b.outputs[0],p.inputs['Normal'])
nt.l(p.outputs[0],o.inputs[0]); p.inputs['Subsurface Weight'].default_value=.35; p.inputs['Subsurface Radius'].default_value=(.03,.035,.04); p.inputs['Subsurface Scale'].default_value=1.0; p.inputs['Coat Weight'].default_value=.4
import numpy as np
from mathutils.bvhtree import BVHTree
ico=bmesh.new(); bmesh.ops.create_icosphere(ico,subdivisions=int(os.environ.get('ICO','2')),radius=1); IV=np.array([v.co[:] for v in ico.verts],np.float32); IF=np.array([[v.index for v in f.verts] for f in ico.faces],np.int32)
rg_=np.random.default_rng(4); cen=[];nor=[]
for n in ('BodyHood','BodyPillars','BodyRearPanelsColor1','BodyRoofPanel','BodyDoorLColor1','BodyDoorLColor2','BodyWindshield','BodyDoorLWindow','BodyWindowsRearSides','BodyHoodTopgrill','BodyPanelsColor2','BodyDoorLMirrorColor1','BodyRearwindow'):
    if n not in D.objects: continue
    a=D.objects[n]; me=a.data.copy(); me.transform(M0 if a==d else (M0@a.matrix_parent_inverse@a.matrix_basis if a.parent==d else a.matrix_world)); me.calc_loop_triangles()
    V=np.array([v.co[:] for v in me.vertices]); Tr=np.array([t.vertices[:] for t in me.loop_triangles]); A,B,C=V[Tr[:,0]],V[Tr[:,1]],V[Tr[:,2]]
    cr_=np.cross(B-A,C-A); ar_=np.linalg.norm(cr_,axis=1)/2; nn=cr_/(ar_[:,None]*2+1e-12)
    ok=((A[:,0]>-.55)|(A[:,2]>.8)); ar_=ar_*ok; k=int(ar_.sum()*3300)
    if k<1: continue
    t_=rg_.choice(len(Tr),k,p=ar_/ar_.sum()); u=rg_.random((k,2)); m_=u.sum(1)>1; u[m_]=1-u[m_]
    cen.append(A[t_]+(B[t_]-A[t_])*u[:,:1]+(C[t_]-A[t_])*u[:,1:]); nor.append(nn[t_])
cen=np.concatenate(cen).astype(np.float32); nor=np.concatenate(nor).astype(np.float32)
# solo caras hacia afuera
sal=((cen-np.array([0,-.2,.35],np.float32))*nor*np.array([1,.45,1.2],np.float32)).sum(1); nor[sal<0]*=-1
rad=(rg_.gamma(1.6,.0085,len(cen))+.008).clip(.008,.05).astype(np.float32); caida=rg_.random(len(cen)).astype(np.float32)
ruidoF=np.sin(cen[:,2]*5.1+cen[:,0]*3)*.12+np.sin(cen[:,0]*7+cen[:,1]*2.3)*.07+rg_.normal(0,.05,len(cen)); yF=cen[:,1]+ruidoF+cen[:,2]*.25
print('ESPUMA',len(cen))
fm=D.meshes.new('espuma'); fo=link(D.objects.new('espuma',fm)); fm.materials.append(esp)
def sm(x): x=np.clip(x,0,1); return x*x*(3-2*x)
def poner_espuma(t):
    e0,e1=T['espuma']; g0,g1=T['agua']; fm.clear_geometry()
    if t<e0 or t>g1+.6: fo.hide_render=True; return
    fo.hide_render=False
    llega=np.interp(yF,[-2.6,2.3],[e0,e1]); va=np.interp(yF,[-2.6,2.3],[g0,g1])+caida*.12
    k=sm((t-llega)/.35)*(1-sm((t-va)/.22)); b=k>.03; k=k[b]
    esc=(t-llega[b])*.012*(.3+caida[b]); sale=np.maximum(0,t-va[b])
    P=cen[b]+nor[b]*((.012+.014*np.sin(cen[b][:,1]*9+cen[b][:,2]*7)*np.sin(cen[b][:,0]*8+cen[b][:,1]*4)+rad[b]*.25)*k)[:,None]; P[:,2]-=esc+sale*sale*5; P[:,0]+=sale*.6; P[:,2]=np.maximum(P[:,2],.01)
    r_=rad[b]*k; nv=len(IV); vs=(IV[None]*r_[:,None,None]*np.array([1,1,.9],np.float32)+P[:,None]).reshape(-1,3).astype(np.float32)
    fs_=(IF[None]+(np.arange(len(P))*nv)[:,None,None]).reshape(-1)
    nF=len(fs_)//3; fm.vertices.add(len(vs)); fm.vertices.foreach_set('co',vs.ravel()); fm.loops.add(len(fs_)); fm.loops.foreach_set('vertex_index',fs_.astype(np.int32)); fm.polygons.add(nF); fm.polygons.foreach_set('loop_start',np.arange(0,nF*3,3,dtype=np.int32)); fm.update(calc_edges=True); fm.shade_smooth()
# ── Agua a presión ──
agua=simple('Agua',Base_Color=(.8,.93,1,1),Roughness=.05,Transmission_Weight=.5,Emission_Color=(.75,.9,1,1),Emission_Strength=.35)
gota=D.meshes.new('gota'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bm.to_mesh(gota); gota.materials.append(agua)
t0,t1=T['agua']; NG=1500
def ypos(t): return -2.65+(t-t0)/(t1-t0)*4.9
for i in range(NG):
    q=link(D.objects.new('g',gota)); ti=t0+random.random()*(t1-t0-.05); y=ypos(ti); vuelo=random.uniform(.10,.2)
    ini=Vector((2.05,y-.3,1.5)); fin=Vector((random.uniform(-.5,1.12),y+random.gauss(0,.13),0)); fin.z=random.uniform(.35,.95) if fin.x>.85 else random.uniform(.9,1.1)
    dirv=(fin-ini).normalized(); q.rotation_mode='QUATERNION'; q.rotation_quaternion=dirv.to_track_quat('Z','Y'); r=random.uniform(.0025,.0065); q.scale=(r,r,r*random.uniform(9,18))
    f=lambda t:t*FPS
    q.hide_render=True; q.keyframe_insert('hide_render',frame=0); q.hide_render=False; q.keyframe_insert('hide_render',frame=int(f(ti))); 
    q.location=ini; q.keyframe_insert('location',frame=f(ti)); q.location=fin; q.keyframe_insert('location',frame=f(ti+vuelo))
    reb=fin+Vector((random.uniform(.05,.55),random.uniform(-.35,.35),random.uniform(.05,.45))); q.location=reb; q.keyframe_insert('location',frame=f(ti+vuelo+.16)); q.scale=(r*1.2,)*3; q.keyframe_insert('scale',frame=f(ti+vuelo+.05)); q.scale=(r,r,r*13); q.keyframe_insert('scale',frame=f(ti+vuelo))
    q.location=reb+Vector((.1,0,-.55)); q.keyframe_insert('location',frame=f(ti+vuelo+.42)); q.hide_render=True; q.keyframe_insert('hide_render',frame=int(f(ti+vuelo+.42)))
negro=simple('Negro',Base_Color=hexa('#17181b'),Roughness=.35); azul=simple('AzulMate',Base_Color=hexa('#2b7fb8'),Roughness=.3,Coat_Weight=.6); cromo=simple('Cromo',Base_Color=(.9,.9,.92,1),Metallic=1.0,Roughness=.12)
def cil(n,r1,r2,h,mat,verts=40):
    me=D.meshes.new(n); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=verts,radius1=r1,radius2=r2,depth=h); bm.to_mesh(me); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=len(p.vertices)==4
    return link(D.objects.new(n,me))
pist=link(D.objects.new('Pistola',None)); 
for (r1,r2,h,z,m) in ((.018,.018,1.0,-.5,cromo),(.032,.024,.12,0.03,negro),(.04,.04,.3,-1.1,azul)):
    c=cil('p',r1,r2,h,m); c.location=(0,0,z); c.parent=pist
pist.rotation_mode='QUATERNION'; pist.rotation_quaternion=(Vector((.55,0,.75))-Vector((2.05,-.3,1.5))).to_track_quat('Z','Y')
fuera=Vector((4.4,-1.2,3.6))
for t,l in ((0,fuera),(t0-.45,fuera),(t0-.02,Vector((2.07,ypos(t0)-.31,1.51))),(t1,Vector((2.07,ypos(t1)-.31,1.51))),(t1+.4,fuera)): key(pist,'location',t,l)
# ── Aspiradora: boquilla y manguera ──
boq=link(D.objects.new('Boquilla',None))
b=cil('b',.17,.045,.2,negro,4); b.scale=(1.15,.42,1); b.rotation_euler=(0,0,math.pi/4*0); b.parent=boq; b.location=(0,0,.1)
b.data.transform(Matrix.Rotation(math.pi/4,4,'Z')); c=cil('b2',.032,.032,.6,cromo); c.parent=boq; c.location=(0,0,.48)
cu=D.curves.new('mang','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.042; cu.bevel_resolution=6; sp=cu.splines.new('BEZIER'); sp.bezier_points.add(2)
for bp,co in zip(sp.bezier_points,((0,0,.76),(.35,.3,1.75),(.7,1.0,3.6))): bp.co=co; bp.handle_left_type=bp.handle_right_type='AUTO'
mang=link(D.objects.new('Manguera',cu)); mm=D.materials.new('mang'); nt=NT(mm); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled',Roughness=.4); p.inputs['Base Color'].default_value=hexa('#2b7fb8'); tc=nt.n('ShaderNodeTexCoord'); w=nt.n('ShaderNodeTexWave',Scale=22.0); w.bands_direction='X'; nt.l(tc.outputs['UV'],w.inputs['Vector']); bb=nt.n('ShaderNodeBump',Strength=1.0,Distance=.02); nt.l(w.outputs[0],bb.inputs['Height']); nt.l(bb.outputs[0],p.inputs['Normal']); nt.l(p.outputs[0],o.inputs[0]); cu.materials.append(mm); mang.parent=boq
boq.rotation_mode='XYZ'
a0,a1=T['asp']; arr=Vector((2.6,-.2,3.2)); base=PISO
R=Matrix.Rotation(.62,3,'Z')
def loc(x,y,z): return base+R@Vector((x,y,z))
ruta=[(a0-.6,arr,(0,0,.6)),(a0,loc(-.12,-.25,.47),(.12,0,.6)),(a0+.5,loc(.14,-.12,.42),(.12,0,.6)),(a0+.9,loc(-.12,.05,.42),(.1,0,.6)),(a0+1.35,loc(.0,.06,.62),(-1.0,0,.6)),(a0+1.8,loc(.0,.13,.86),(-1.0,0,.6)),(a1,loc(0,-.05,1.0),(-.3,0,.6)),(a1+.5,arr,(0,0,.6))]
for t,l,r in [(0,arr,(0,0,.6))]+ruta: key(boq,'location',t,l); key(boq,'rotation_euler',t,Euler(r))
mig=simple('Miga',Base_Color=hexa('#8a6a45'),Roughness=.9); mm2=D.meshes.new('miga'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bm.to_mesh(mm2); mm2.materials.append(mig)
def boqpos(t):
    for (ta,la,_),(tb,lb,_) in zip(ruta,ruta[1:]):
        if ta<=t<=tb: return la.lerp(lb,(t-ta)/(tb-ta))
    return ruta[-1][1]
for i in range(110):
    q=link(D.objects.new('m',mm2)); tq=random.uniform(a0+.1,a0+1.7); r=random.uniform(.004,.011); q.scale=(r,r*1.3,r*.8)
    f=boqpos(tq); s=f+Vector((random.gauss(0,.13),random.gauss(0,.13),-.0)); 
    if tq<a0+1.1: s.z=base.z+random.uniform(.40,.43)
    q.location=C0; q.hide_render=True; q.keyframe_insert('hide_render',frame=0); q.location=s; q.keyframe_insert('location',frame=T['sale'][1]*FPS+1); q.hide_render=False; q.keyframe_insert('hide_render',frame=int(T['sale'][1]*FPS+1)); q.keyframe_insert('location',frame=(tq-.12)*FPS); q.location=f+Vector((0,0,.06)); q.keyframe_insert('location',frame=tq*FPS); q.hide_render=True; q.keyframe_insert('hide_render',frame=int(tq*FPS)+1)
# ── Estudio: piso mojado, paredes y luces hexagonales ──
def plano(n,sx,sy,mat,loc,rot=(0,0,0)):
    me=D.meshes.new(n); me.from_pydata([(-sx,-sy,0),(sx,-sy,0),(sx,sy,0),(-sx,sy,0)],[],[(0,1,2,3)]); me.materials.append(mat); o=link(D.objects.new(n,me)); o.location=loc; o.rotation_euler=rot; return o
pi=D.materials.new('Piso'); nt=NT(pi); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled'); g=nt.n('ShaderNodeNewGeometry'); n1=nt.n('ShaderNodeTexNoise',Scale=.9,Detail=6.0); n2=nt.n('ShaderNodeTexNoise',Scale=9.0,Detail=8.0,Roughness=.7)
for q in (n1,n2): nt.l(g.outputs['Position'],q.inputs['Vector'])
cr=nt.n('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=hexa('#2a3037'); cr.color_ramp.elements[1].color=hexa('#535c65'); nt.l(n2.outputs[0],cr.inputs[0]); nt.l(cr.outputs[0],p.inputs['Base Color'])
moj=nt.smooth(n1.outputs[0],.44,.56); rg=nt.math('SUBTRACT',.5,nt.math('MULTIPLY',moj,.44)); nt.l(rg,p.inputs['Roughness']); bu=nt.n('ShaderNodeBump',Strength=.12,Distance=.01); nt.l(n2.outputs[0],bu.inputs['Height']); nt.l(bu.outputs[0],p.inputs['Normal']); nt.l(p.outputs[0],o.inputs[0])
plano('piso',30,30,pi,(0,0,-.005))
par=simple('Pared',Base_Color=hexa('#39444e'),Roughness=.8); plano('fondo',14,5,par,(-5.2,0,4),(math.pi/2,0,math.pi/2)); plano('fondo2',14,5,par,(0,5.6,4),(math.pi/2,0,0))
luz=D.materials.new('Luz'); nt=NT(luz); o=nt.n('ShaderNodeOutputMaterial'); e=nt.n('ShaderNodeEmission'); e.inputs[0].default_value=(.86,.94,1,1); e.inputs[1].default_value=15; nt.l(e.outputs[0],o.inputs[0])
# Panal de luces en el techo
R_=.92; bmh=bmesh.new(); ar=set()
for i in range(-2,3):
    for j in range(-3,4):
        cx=R_*1.5*i; cy=R_*math.sqrt(3)*(j+(i%2)/2); vs=[(round(cx+R_*math.cos(math.pi/3*k),3),round(cy+R_*math.sin(math.pi/3*k),3)) for k in range(6)]
        for a,b_ in zip(vs,vs[1:]+vs[:1]): ar.add(tuple(sorted((a,b_))))
for a,b_ in ar:
    a,b_=Vector((*a,0)),Vector((*b_,0)); u=(b_-a).normalized(); n_=Vector((-u.y,u.x,0))*.026; a+=u*.05; b_-=u*.05
    bmh.faces.new([bmh.verts.new(x) for x in (a-n_,b_-n_,b_+n_,a+n_)])
mh=D.meshes.new('panal'); bmh.to_mesh(mh); mh.materials.append(luz); ph=link(D.objects.new('panal',mh)); ph.location=(0,0,3.25)
def area(n,loc,dst,sx,sy,w,col=(1,1,1)):
    l=D.lights.new(n,'AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=w; l.color=col; o=link(D.objects.new(n,l)); o.location=loc; o.rotation_euler=(Vector(dst)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
area('clave',(5.5,-4.5,4.2),(0,0,.5),2.5,2.5,330,(1,.95,.88)); area('azul',(-4.6,3.6,2.4),(0,0,.7),3,1.4,260,(.35,.62,1)); area('relleno',(6,3,2.2),(1,0,.5),3,2,90,(.8,.9,1))
# Barra de luz que recorre la pintura al final
br=area('brillo',(3.4,-3.9,1.9),(.6,-3.9,.6),.16,3.0,0,(1,1,1))
for t,y,w in ((0,-4.2,0),(T['luz'][0],-4.2,0),(T['luz'][0]+.25,-3.9,130),(T['luz'][1]-.25,3.2,130),(T['luz'][1],3.6,0)):
    br.location=(3.4,y,1.9); br.keyframe_insert('location',frame=t*FPS); br.data.energy=w; br.data.keyframe_insert('energy',frame=t*FPS)
W=D.worlds.new('w'); S.world=W; W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(.10,.15,.2,1); W.node_tree.nodes['Background'].inputs[1].default_value=.35
# ── Cámara: paneo lento que regresa ──
cam=D.cameras.new('c'); cam.lens=40; cam.dof.use_dof=True; cam.dof.aperture_fstop=4.0; co=link(D.objects.new('cam',cam)); S.camera=co
mira=link(D.objects.new('mira',None)); mira.location=(.42,-.12,.55); cam.dof.focus_object=mira; tc=co.constraints.new('TRACK_TO'); tc.target=mira; tc.track_axis='TRACK_NEGATIVE_Z'; tc.up_axis='UP_Y'
def camp(t):
    f=t/DUR*2*math.pi; a=math.radians(-43+7*math.sin(f)); r=6.75-.35*math.cos(f); return Vector((r*math.cos(a),r*math.sin(a),1.75+.22*math.cos(f)))
for k in range(0,29): key(co,'location',k*DUR/28,camp(k*DUR/28))
# ── Render ──
S.frame_start=0; S.frame_end=N-1; S.render.fps=FPS; S.render.engine='CYCLES'; c=S.cycles; c.device='CPU'
W_=int(os.environ.get('W','960')); S.render.resolution_x=W_; S.render.resolution_y=int(W_*.5625); c.samples=int(os.environ.get('SPP','24')); c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'
c.max_bounces=6; c.diffuse_bounces=2; c.glossy_bounces=3; c.transmission_bounces=5; c.transparent_max_bounces=8; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=4
S.render.use_persistent_data=True; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.35
S.render.image_settings.file_format='JPEG'; S.render.image_settings.quality=95
out=os.environ.get('OUT','p'); os.makedirs(out,exist_ok=True)
fs=[int(float(x)*FPS) for x in sys.argv[1].split(',')] if len(sys.argv)>1 and ',' in sys.argv[1] or len(sys.argv)==2 else range(int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]))
lim=float(os.environ.get('LIM','1e9')); ini=time.time()
for f in fs:
    if f>=N: continue
    fn=f'{out}/{f:04d}.jpg'
    if os.path.exists(fn) and len(sys.argv)>2: continue
    if time.time()-ini>lim: break
    t=time.time(); S.frame_set(f); poner_espuma(f/FPS); S.render.filepath=os.path.abspath(fn); bpy.ops.render.render(write_still=True); print('CUADRO',f,round(time.time()-t,1),flush=True)
