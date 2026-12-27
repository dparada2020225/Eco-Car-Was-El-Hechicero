"""Detallado en 3D: deportivo, sedán, pickup o moto (Blender 5.3, bpy, Cycles en CPU).
VEH=sedan W=800 SPP=10 OUT=f_sedan python3 escena2.py 0 384 2     # cuadros
VEH=moto python3 escena2.py 1.6,4.3                               # muestras por segundo
Los modelos (CC BY 4.0) y su crédito están en VEHICULOS de src/publico/detallado.ts: no se quita.
Primero los cuadros pares (12 por segundo, luego ffmpeg minterpolate a 24) y después los impares
donde algo va rápido: asientos 19-88 y 149-196, llantas 241-285."""
import bpy,math,random,sys,time,os,bmesh
import numpy as np
from mathutils import Vector,Matrix,Euler
random.seed(5)
VEH=os.environ.get('VEH','sedan'); MOTO=VEH=='moto'
FPS=24; DUR=16.0; N=int(FPS*DUR)
T=dict(abre=(.2,1.0),sale=(.8,3.6),asp=(3.8,6.2),entra=(6.2,8.1),cierra=(8.0,8.6),espuma=(8.7,10.2),llantas=(10.1,11.8),agua=(12.0,13.6),luz=(13.8,15.5))
bpy.ops.wm.read_factory_settings(use_empty=True)
D=bpy.data; S=bpy.context.scene
def hexa(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
def link(o): S.collection.objects.link(o); return o
def key(o,path,t,v,idx=-1):
    setattr(o,path,v); o.keyframe_insert(path,frame=t*FPS)
def sm(x): x=np.clip(x,0,1); return x*x*(3-2*x)
R180=Matrix.Rotation(math.pi,4,'Z')
# ── Fichas de los vehículos (trompa hacia -Y, lado izquierdo +X, piso en z=0) ──
def fr(lo,hi): c=(lo+hi)/2; return c
FICHAS=dict(
 deportivo=dict(arch='kh/Models/CarConcept/glTF/CarConcept.gltf',T=Matrix(),y=(-2.6,2.3),
  pintura={'Paint 1':('#1467ad',.35,.34),'Paint 2':('#0c0d10',.2,.25)},vidrio=('Glass',),lodo=('Tire','Wheel','Rim','Brake'),
  puertas=[(('BodyDoorL',),(1.0,-.93,.55),(-24,0,56))],
  asientos=dict(objs='InteriorSeats',f=lambda lo,hi:(lambda c:0 if c[0]>.28 else 2 if c[0]<-.28 else 1 if c[1]<.1 else 3)((lo+hi)/2)),
  sal=(1.25,.0),ruedas=('WheelFrontL','WheelRearL')),
 sedan=dict(arch='sd/sedan.gltf',T=R180,y=(-2.25,2.6),
  pintura={'primary':('#8a1424',.35,.32)},vidrio=('glass',),lodo=('wheel','black'),
  puertas=[(('Object.002','Object_002'),(.88,-.82,.6),(0,0,-66)),(('Object.003','Object_003'),(.90,.34,.6),(0,0,-62))],
  asientos=dict(objs='Salon_Salon.5|Salon_Salon.6|Salon_interior.001',f=None),quita=('Plane_Material',),
  sal=(1.35,.1),ruedas=('wheel.003','wheel.002')),
 pickup=dict(arch='pk/pickup.gltf',T=Matrix(),y=(-2.7,2.65),
  pintura={'CARPAINT':('#14583f',.35,.32)},vidrio=('GLASS_Mat',),lodo=('TYRE','Carbon','stand_Metal','bottom_Metal','STEEL'),
  puertas=[(('Object_31','Object_32','Object_33','Object_34','Object_35','Object_36'),(.93,-1.06,.8),(0,0,-68))],
  asientos=dict(objs='Object_9(?!\d)',f=lambda lo,hi:0 if lo[0]>.1 else 1 if hi[0]<-.1 else -1),
  sal=(1.45,.0),ruedas=('Object_24|Object_23','Object_28|Object_27')),
 moto=dict(arch='moto/drone-2025/computer_vision/Models/Motorcycle/scene.gltf',T=Matrix.Translation((0,.14,0))@Matrix.Scale(.8,4)@Matrix.Translation((0,0,.357)),y=(-1.1,1.1),
  pintura={'tanque':(None,.3,.28)},vidrio=(),lodo=('Pneu','metal_claro','plastico_preto','Motor','luzes'),puertas=[],
  asientos=dict(objs='banco',f=lambda lo,hi:0),sal=(.55,.25),ruedas=('@-.92','@.80')),
)
F=FICHAS[VEH]; import re
bpy.ops.import_scene.gltf(filepath=F['arch'])
for w in ('WheelFrontL','WheelFrontR'):
    if w in D.objects: o=D.objects[w]; o.rotation_mode='XYZ'; o.rotation_euler=(0,0,0) if abs(o.rotation_euler.z)<1 else (0,0,math.pi)
bpy.context.view_layer.update()
# Hornear posiciones: todo en coordenadas del mundo
padre={o.name:(lambda p:[p.name]+padre_(p) if p else [])(o.parent) for o in []}
def cadena(o):
    r=[o.name]
    while o.parent: o=o.parent; r.append(o.name)
    return r
MM=[]
for o in list(D.objects):
    if o.type=='MESH' and o.name!='Icosphere' and not any(q in o.name for q in F.get('quita',())): MM.append((o,cadena(o),F['T']@o.matrix_world))
for o,c,M in MM:
    me=o.data.copy(); me.transform(M)
    if M.determinant()<0: me.flip_normals()
    o.data=me; o['cad']='/'.join(c)
for o,c,M in MM: o.parent=None; o.matrix_world=Matrix()
vivos={o for o,_,_ in MM}
for o in list(D.objects):
    if o not in vivos: D.objects.remove(o)
bpy.context.view_layer.update()
def busca(p): return [o for o in vivos if re.search(p,o['cad'])]
def caja(os_):
    P=np.concatenate([np.array([v.co[:] for v in o.data.vertices]) for o in os_]); return P.min(0),P.max(0)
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
def barrido(nt,ks,ruido=.35,ancho=.25):
    """1 donde ya pasó el barrido (de la trompa hacia atrás), con borde irregular"""
    g=nt.n('ShaderNodeNewGeometry'); x=nt.n('ShaderNodeSeparateXYZ'); nt.l(g.outputs['Position'],x.inputs[0])
    no=nt.n('ShaderNodeTexNoise',Scale=3.0,Detail=5.0); nt.l(g.outputs['Position'],no.inputs['Vector'])
    y=nt.math('ADD',x.outputs[1],nt.math('MULTIPLY',nt.math('SUBTRACT',no.outputs[0],.5),ruido*2)); y=nt.math('ADD',y,nt.math('MULTIPLY',x.outputs[2],.25))
    v=nt.n('ShaderNodeValue'); anim(v.outputs[0],ks)
    return nt.smooth(nt.math('SUBTRACT',v.outputs[0],y),0,ancho)

Y0,Y1=F['y'][0]-.45,F['y'][1]+.35
nada=Matrix()
def lodo(m,nivel=0.,k=1.,rueda=False):
    """Mezcla lodo encima del material tal como venga; el agua se lo lleva."""
    if m.get('lodo'): return
    m['lodo']=1; m.use_nodes=True
    nt=NT.__new__(NT); nt.t=m.node_tree; out=next(n for n in nt.t.nodes if n.type=='OUTPUT_MATERIAL'); src=out.inputs[0].links[0].from_socket
    g=nt.n('ShaderNodeNewGeometry'); x=nt.n('ShaderNodeSeparateXYZ'); nt.l(g.outputs['Position'],x.inputs[0])
    e=1.6 if MOTO else 1
    n1=nt.n('ShaderNodeTexNoise',Scale=2.6*e,Detail=9.0,Roughness=.68); nt.l(g.outputs['Position'],n1.inputs['Vector'])
    n2=nt.n('ShaderNodeTexNoise',Scale=26.0*e,Detail=6.0,Roughness=.6); nt.l(g.outputs['Position'],n2.inputs['Vector'])
    alt=nt.math('MULTIPLY',x.outputs[2],-.62*(1.15 if MOTO else 1))
    s=nt.math('ADD',nt.math('ADD',nt.math('ADD',nt.math('MULTIPLY',n1.outputs[0],1.35),alt),nt.math('MULTIPLY',n2.outputs[0],.42)),nivel)
    cant=nt.math('MULTIPLY',nt.math('MAXIMUM',nt.smooth(s,.50,.72),nt.math('MULTIPLY',nt.smooth(s,.2,.9),.5)),k)
    limpio=barrido(nt,[(0,Y0),(T['agua'][0],Y0),(T['agua'][1],Y1)]) if not rueda else barrido(nt,PASE,.12,.2)
    if MOTO and not rueda:
        cerca=None
        for R_ in RU:
            dy=nt.math('SUBTRACT',x.outputs[1],R_[1]); dz=nt.math('SUBTRACT',x.outputs[2],R_[2]); q=nt.math('LESS_THAN',nt.math('SQRT',nt.math('ADD',nt.math('MULTIPLY',dy,dy),nt.math('MULTIPLY',dz,dz))),R_[3]*.8); cerca=q if cerca is None else nt.math('MAXIMUM',cerca,q)
        limpio=nt.math('MAXIMUM',limpio,nt.math('MULTIPLY',cerca,barrido(nt,PASE,.12,.2)))
    cant=nt.math('MULTIPLY',cant,nt.math('SUBTRACT',1.0,limpio))
    d=nt.n('ShaderNodeBsdfPrincipled',Roughness=.92); cr=nt.n('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color=hexa('#5b4029'); cr.color_ramp.elements[1].color=hexa('#a98a63'); nt.l(n2.outputs[0],cr.inputs[0]); nt.l(cr.outputs[0],d.inputs['Base Color'])
    bm=nt.n('ShaderNodeBump',Strength=.7,Distance=.02); nt.l(s,bm.inputs['Height']); nt.l(bm.outputs[0],d.inputs['Normal'])
    mx=nt.n('ShaderNodeMixShader'); nt.l(cant,mx.inputs[0]); nt.l(src,mx.inputs[1]); nt.l(d.outputs[0],mx.inputs[2]); nt.l(mx.outputs[0],out.inputs[0])
def pinta(m,col,metal,rough):
    img=None
    if col is None: img=next((l.from_node.image for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED' for l in n.inputs['Base Color'].links if l.from_node.type=='TEX_IMAGE'),None)
    nt=NT(m); out=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled'); p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough; p.inputs['Coat Weight'].default_value=1; p.inputs['Coat Roughness'].default_value=.02
    if img: im=nt.n('ShaderNodeTexImage'); im.image=img; nt.l(im.outputs[0],p.inputs['Base Color'])
    else: p.inputs['Base Color'].default_value=hexa(col or '#b3121d')
    vo=nt.n('ShaderNodeTexVoronoi',Scale=900.0); g=nt.n('ShaderNodeTexCoord'); nt.l(g.outputs['Object'],vo.inputs['Vector']); b=nt.n('ShaderNodeBump',Strength=.1,Distance=.001); nt.l(vo.outputs['Color'],b.inputs['Height']); nt.l(b.outputs[0],p.inputs['Normal'])
    nt.l(p.outputs[0],out.inputs[0])
def simple(name,**k):
    m=D.materials.new(name) if name not in D.materials else D.materials[name]; nt=NT(m); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled')
    for a,v in k.items(): p.inputs[a.replace('_',' ')].default_value=v
    nt.l(p.outputs[0],o.inputs[0]); return m
# Llantas: material propio para que el lodo no cambie otras piezas
RU=[]
for r in F['ruedas']:
    if r[0]=='@':
        y=float(r[1:]); y0=y; RU.append(None); continue
    q=busca(r); lo,hi=caja(q); RU.append((hi[0],(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,(hi[2]-lo[2])/2,q))
if MOTO:
    q=busca('Pneu')[0]; P=np.array([v.co[:] for v in q.data.vertices])
    RU=[]
    for s in (-1,1):
        p=P[P[:,1]*s>0]; lo,hi=p.min(0),p.max(0); RU.append((hi[0]+.03,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2,(hi[2]-lo[2])/2,[q] if s<0 else []))
    print('RUEDAS',[tuple(round(float(z),2) for z in r[:4]) for r in RU])
la,lb=T['llantas']; lm=(la+lb)/2; f_,t_=RU[0],RU[1]
PASE=[(0,Y0),(la,f_[1]-f_[3]-.15),(lm-.05,f_[1]+f_[3]+.4),(lm+.05,t_[1]-t_[3]-.15),(lb,t_[1]+t_[3]+.45)]
for m in list(D.materials):
    if not m.users: continue
    v=next((v for q,v in F['pintura'].items() if m.name.startswith(q)),None)
    if v: pinta(m,*v); lodo(m)
    elif any(m.name.startswith(q) for q in F['vidrio']): simple(m.name,Base_Color=hexa('#9fb8c4'),Roughness=.0,Transmission_Weight=1.0,IOR=1.05,Coat_Weight=.6,Coat_Roughness=.0); m.use_backface_culling=False; m.blend_method='OPAQUE' if hasattr(m,'blend_method') else None
if VEH=='deportivo':
    simple('Tireside',Base_Color=hexa('#141416'),Roughness=.75)
    if D.materials.get('License'): simple('License',Base_Color=(1,1,1,1))
    for o in busca('InteriorSteeringEmblem'): o.hide_render=True
ruedas=set(busca('[Ww]heel|TYRE|Pneu|Object_(23|24|25|26|27|28|29|30)(?!\d)')) if not MOTO else set(busca('Pneu'))
for o in ruedas:
    for i,m in enumerate(o.data.materials):
        if not m: continue
        c=D.materials.get(m.name+'_rueda') or m.copy(); c.name=m.name.split('_rueda')[0]+'_rueda'; o.data.materials[i]=c; lodo(c,.22,.95,True)
for m in list(D.materials):
    if m.users and not m.name.endswith('_rueda') and any(m.name.startswith(q) for q in F['lodo']): lodo(m,.02 if MOTO else .0,.9)
# ── Asientos: se separan por piezas sueltas de la malla ──
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def piezas(o):
    V=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',V); V=V.reshape(-1,3); E=np.empty(len(o.data.edges)*2,int); o.data.edges.foreach_get('vertices',E); E=E.reshape(-1,2)
    _,inv=np.unique(V.round(4),axis=0,return_inverse=True); inv=inv.ravel(); k=inv.max()+1
    n,l=connected_components(coo_matrix((np.ones(len(E)),(inv[E[:,0]],inv[E[:,1]])),shape=(k,k)),directed=False); return V,l[inv],n
def f_sedan(lo,hi):
    ax=min(abs(lo[0]),abs(hi[0])) if lo[0]*hi[0]>0 else 0
    if ax>.64 or hi[2]>1.33 or lo[2]<.22 or max(abs(lo[0]),abs(hi[0]))>.77: return -1
    if lo[1]>.5 and hi[2]<.7 and ax>.58 and max(abs(lo[0]),abs(hi[0]))>.73: return -1  # molduras del piso, no son del asiento
    if lo[1]>-.52 and hi[1]<.41 and ax>=.095: return 0 if lo[0]>0 else 1
    if lo[1]>.34 and hi[1]<1.335 and (ax>.1 or hi[0]-lo[0]>1): return 9 if lo[0]*hi[0]<0 else 2 if lo[0]>0 else 3
    return -1
fs=F['asientos']['f'] or f_sedan; grupos={}
if VEH=='sedan':  # sin marcas ni emblemas
    for o in busca('pered det|Object.001|wheel|Salon_|dno_'):
        V,l,n=piezas(o); lo=np.full((n,3),9.); hi=np.full((n,3),-9.); np.minimum.at(lo,l,V); np.maximum.at(hi,l,V); c=(lo+hi)/2; t=hi-lo; nm=o['cad'].split('/')[0]
        if 'pered' in nm: z=(abs(c[:,0])<.05)&(t[:,0]<.2)&(lo[:,2]>.67)&(hi[:,2]<.77)&(lo[:,1]<-2.06)&(t[:,0]>.015)
        elif 'Object' in nm: z=(lo[:,2]>1.005)&(hi[:,2]<1.12)&(t[:,0]<.2)&('primary' not in nm)
        elif 'wheel' in nm: z=(t.max(1)<.065)&(abs(c[:,2]-.325)<.02)&(np.minimum(abs(c[:,1]-1.49),abs(c[:,1]+1.29))<.03)
        else: z=(lo[:,0]>.32)&(hi[:,0]<.48)&(lo[:,2]>.77)&(hi[:,2]<.9)&(hi[:,1]<-.4)&(t[:,0]>.01)
        if z.any():
            bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); mk=z[l]; bmesh.ops.delete(bm,geom=[v for v in bm.verts if mk[v.index]],context='VERTS'); bm.to_mesh(o.data); print('LOGO',nm,int(z.sum()))
    bpy.context.view_layer.update()
def recorta(o,vmask,nombre):
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); b2=bm.copy(); b2.verts.ensure_lookup_table()
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if vmask[v.index]],context='VERTS'); bmesh.ops.delete(b2,geom=[v for v in b2.verts if not vmask[v.index]],context='VERTS')
    me=D.meshes.new(nombre); b2.to_mesh(me)
    for m in o.data.materials: me.materials.append(m)
    bm.to_mesh(o.data); return link(D.objects.new(nombre,me))
for o in busca(F['asientos']['objs']):
    V,l,n=piezas(o); lo=np.full((n,3),9.); hi=np.full((n,3),-9.); np.minimum.at(lo,l,V); np.maximum.at(hi,l,V)
    g=np.array([fs(lo[i],hi[i]) for i in range(n)])[l]
    for k in sorted(set(g)-{-1}):
        q=recorta(o,g==k,f'as{k}_{o.name}')if (g==k).sum() else None
        V,l2,n2=piezas(o) if len(o.data.vertices) else (V,l,n); 
        if len(o.data.vertices): 
            lo=np.full((n2,3),9.); hi=np.full((n2,3),-9.); np.minimum.at(lo,l2,V); np.maximum.at(hi,l2,V); g=np.array([fs(lo[i],hi[i]) for i in range(n2)])[l2]
        if k==9:   # respaldo corrido: se parte a la mitad
            for s,kk in ((1,2),(-1,3)):
                me=q.data.copy(); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,0),plane_no=(s,0,0),clear_inner=True); bm.to_mesh(me); grupos.setdefault(kk,[]).append(link(D.objects.new('mitad',me)))
            D.objects.remove(q)
        elif q: grupos.setdefault(k,[]).append(q)
polv={}
def empolva(m):
    if m.name in polv: return polv[m.name]
    c=m.copy(); c.name=m.name+'_as'; nt=NT.__new__(NT); nt.t=c.node_tree; p=next(n for n in nt.t.nodes if n.type=='BSDF_PRINCIPLED')
    if VEH=='sedan': p.inputs['Base Color'].default_value=hexa('#c4bba9' if 'Salon.5' in m.name else '#30333a'); p.inputs['Roughness'].default_value=.6
    if VEH=='deportivo': p.inputs['Base Color'].default_value=hexa('#d9dde1' if 'Color1' in m.name or '3' in m.name else '#23262b')
    tc=nt.n('ShaderNodeTexCoord'); no=nt.n('ShaderNodeTexNoise',Scale=9.0,Detail=9.0,Roughness=.7); nt.l(tc.outputs['Object'],no.inputs['Vector'])
    v=nt.n('ShaderNodeValue'); anim(v.outputs[0],[(0,1.0),(T['asp'][0]+.2,1.0),(T['asp'][1]-.3,0.0)])
    f=nt.math('MULTIPLY',nt.math('MULTIPLY',nt.smooth(no.outputs[0],.38,.60),v.outputs[0]),.85); mix=nt.n('ShaderNodeMix',_data_type='RGBA'); bc=p.inputs['Base Color']
    if bc.links: nt.l(bc.links[0].from_socket,mix.inputs[6])
    else: mix.inputs[6].default_value=bc.default_value[:]
    mix.inputs[7].default_value=hexa('#b39770'); nt.l(f,mix.inputs[0]); nt.l(mix.outputs[2],bc); polv[m.name]=c; return c
DEST={'deportivo':[(2.2,1.45,.5),(2.35,-1.35,.35),(2.0,-2.45,.3),(1.95,2.45,.5)],'sedan':[(2.15,-1.55,.45),(1.95,-2.6,.35),(2.15,1.6,.45),(1.85,2.6,.4)],'pickup':[(2.2,1.6,.5),(2.2,-1.75,.4)],'moto':[(1.05,.95,.9)]}[VEH]
SILLAS=[]; ns=len(grupos); esp_s=(T['sale'][1]-T['sale'][0]-1.15)/max(1,ns-1); esp_e=(T['entra'][1]-T['entra'][0]-1.05)/max(1,ns-1)
for i,k in enumerate(sorted(grupos)):
    q=grupos[k]; lo,hi=caja(q); C=Vector(((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2])); print('ASIENTO',k,lo.round(2),hi.round(2),len(q))
    e=link(D.objects.new(f'Silla{k}',None)); e.location=C; e.rotation_mode='XYZ'
    for o in q:
        o.data.transform(Matrix.Translation(-C)); o.parent=e; o.matrix_parent_inverse=Matrix()
        for a,m in enumerate(o.data.materials): 
            if m: o.data.materials[a]=empolva(m)
    dx,dy,rz=DEST[i]; piso=Vector((dx,dy,.0 if not MOTO else .30)); sx,sy=F['sal']; yy=sy if VEH!='sedan' else (-.22 if k<2 else .78)
    p1=C+Vector((0,0,.10)); p2=Vector((sx,yy,C.z+.12)); p3=Vector((sx+.45 if not MOTO else .8,(yy+dy)/2,C.z+.25))
    if MOTO: p1=C+Vector((0,0,.35)); p2=Vector((.5,C.y,C.z+.4))
    a=T['sale'][0]+i*esp_s; b=T['entra'][0]+(ns-1-i)*esp_e
    R=.0
    for t,l,r in ((0,C,0),(a,C,0),(a+.2,p1,0),(a+.55,p2,0),(a+.82,p3,rz*.5),(a+1.15,piso,rz),(b,piso,rz),(b+.3,p3,rz*.5),(b+.55,p2,0),(b+.88,p1,0),(b+1.05,C,0)):
        key(e,'location',t,l); key(e,'rotation_euler',t,Euler((0,0,r)))
    SILLAS.append(dict(piso=piso,rz=rz,alto=hi[2]-lo[2],fondo=hi[1]-lo[1]))
bpy.context.view_layer.update()
# ── Puntos de espuma y de agua sobre la superficie ya armada ──
dg=bpy.context.evaluated_depsgraph_get(); rg=np.random.default_rng(4)
for e in [o for o in D.objects if o.name.startswith('Silla')]: pass
cen=[];nor=[];esr=[]
pint=[o for o in vivos if any(m and any(m.name.startswith(q) for q in list(F['pintura'])+list(F['vidrio'])+(['plastico_preto','metal_claro','Motor'] if MOTO else ['Carbon'] if VEH=='pickup' else [])) for m in o.data.materials)]
def muestrea(o,dens,rueda):
    me=o.data; me.calc_loop_triangles(); V=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); Tr=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',Tr); Tr=Tr.reshape(-1,3)
    A,B,C=V[Tr[:,0]],V[Tr[:,1]],V[Tr[:,2]]; cr=np.cross(B-A,C-A); ar=np.linalg.norm(cr,axis=1)/2; nn=cr/(ar[:,None]*2+1e-12)
    ok=((A[:,0]>(-.5 if not MOTO else -.05))|(A[:,2]>(.8 if not MOTO else .6)))
    if rueda: ok&=(A[:,0]>(.5 if not MOTO else -.02))&(nn[:,0]>-.3)
    ar=ar*ok; k=int(ar.sum()*dens)
    if k<1: return
    t=rg.choice(len(Tr),k,p=ar/ar.sum()); u=rg.random((k,2)); m=u.sum(1)>1; u[m]=1-u[m]; P=A[t]+(B[t]-A[t])*u[:,:1]+(C[t]-A[t])*u[:,1:]; Q=nn[t]
    for p,n in zip(P,Q):
        n=Vector(n); p=Vector(p)
        for s in (1,-1):
            if n.x*s<-.25 and n.z*s<.5 and not MOTO: continue
            if VEH=='pickup' and abs(p.x)<.86 and p.y>.32 and p.z<1.5 and not rueda: continue
            if not S.ray_cast(dg,p+n*s*.012,n*s,distance=.5)[0]: cen.append(p[:]); nor.append((n*s)[:]); esr.append(.8 if rueda or MOTO and any(math.hypot(p.y-R_[1],p.z-R_[2])<R_[3]*.85 for R_ in RU) else .86); break
t0_=time.time()
for o in sorted(pint,key=lambda o:o.name):
    if o not in ruedas: muestrea(o,3900 if not MOTO else 11000,False)
for o in sorted(ruedas,key=lambda o:o.name): muestrea(o,6500 if not MOTO else 9000,True)
cen=np.array(cen,np.float32); nor=np.array(nor,np.float32); esr=np.array(esr,np.float32)
mx_=60000
if len(cen)>mx_: s=rg.choice(len(cen),mx_,replace=False); cen,nor,esr=cen[s],nor[s],esr[s]
print('ESPUMA',len(cen),round(time.time()-t0_,1))
G0,G1=T['agua']; ya,yb=F['y']
def ypos(t): return ya-.05+(t-G0)/(G1-G0)*(yb-ya)
GX,GZ=(2.45,1.65) if VEH=='pickup' else (2.35,1.5) if not MOTO else (1.45,1.15)
GOT=[]
for i in range(3400):
    ti=G0+random.random()*(G1-G0-.05); y=ypos(ti); ini=Vector((GX,y-.3,GZ)); z=random.uniform(.08,1.35) if random.random()<.7 else random.uniform(.05,.6)
    if MOTO: z*=.75
    dst=Vector((.55 if not MOTO else 0,y+random.gauss(0,.15),z)); h=S.ray_cast(dg,ini,(dst-ini).normalized(),distance=4)
    if h[0]: GOT.append((ti,ini,h[1].copy(),h[2].copy()))
GOT=sorted(random.sample(GOT,min(len(GOT),2100)),key=lambda q:q[0]); print('GOTAS',len(GOT))
# ── Puertas ──
for pats,bis,ang in F['puertas']:
    q=[o for p in pats for o in busca(p+r'(?!\d)')]; piv=link(D.objects.new('Bisagra',None)); piv.location=bis; piv.rotation_mode='XYZ'
    for o in set(q): o.data.transform(Matrix.Translation(-Vector(bis))); o.parent=piv; o.matrix_parent_inverse=Matrix()
    print('PUERTA',len(set(q)))
    for t,a in ((0,0),(T['abre'][0],0),(T['abre'][1],1),(T['cierra'][0],1),(T['cierra'][1],0)): key(piv,'rotation_euler',t,Euler([math.radians(x)*a for x in ang]))
# ── Espuma ──
esp=D.materials.new('Espuma'); nt=NT(esp); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled',Roughness=.5); p.inputs['Base Color'].default_value=(.93,.96,.98,1)
g=nt.n('ShaderNodeNewGeometry'); bu=nt.n('ShaderNodeTexVoronoi',Scale=55.0); nt.l(g.outputs['Position'],bu.inputs['Vector']); b=nt.n('ShaderNodeBump',Strength=.55,Distance=.012); nt.l(bu.outputs[0],b.inputs['Height']); b.invert=True; nt.l(b.outputs[0],p.inputs['Normal'])
nt.l(p.outputs[0],o.inputs[0]); p.inputs['Subsurface Weight'].default_value=.35; p.inputs['Subsurface Radius'].default_value=(.03,.035,.04); p.inputs['Subsurface Scale'].default_value=1.0; p.inputs['Coat Weight'].default_value=.4
ico=bmesh.new(); bmesh.ops.create_icosphere(ico,subdivisions=2,radius=1); IV=np.array([v.co[:] for v in ico.verts],np.float32); IF=np.array([[v.index for v in f.verts] for f in ico.faces],np.int32)
em=.62 if MOTO else 1; esrue=esr==np.float32(.8)
rad=((rg.gamma(1.6,.0085,len(cen))+.008).clip(.008,.05)*esr*(.5 if MOTO else 1)).astype(np.float32); caida=rg.random(len(cen)).astype(np.float32)
yF=cen[:,1]+np.sin(cen[:,2]*5.1+cen[:,0]*3)*.12+np.sin(cen[:,0]*7+cen[:,1]*2.3)*.07+rg.normal(0,.05,len(cen))+cen[:,2]*.25
fm=D.meshes.new('espuma'); fo=link(D.objects.new('espuma',fm)); fm.materials.append(esp)
def cepillo(t):
    """centro del cepillo en el plano de la llanta"""
    a,b=T['llantas']; m=(a+b)/2; r=RU[0] if t<m else RU[1]; w=(t-a)*2*math.pi*1.55; return Vector((r[0]+.05*em,r[1]+math.cos(w)*r[3]*.58,r[2]+math.sin(w)*r[3]*.58)),r
def poner_espuma(t):
    e0,e1=T['espuma']; g0,g1=T['agua']; fm.clear_geometry()
    if t<e0 or t>g1+.6: fo.hide_render=True; return
    fo.hide_render=False
    llega=np.interp(yF,[ya,yb],[e0,e1]); va=np.interp(yF,[ya,yb],[g0,g1])+caida*.12
    k=sm((t-llega)/.35)*(1-sm((t-va)/.22)); b=k>.03; k=k[b]
    # detrás del cepillo queda poca espuma en la llanta y el rin limpio
    pr=np.interp(t,[a for a,_ in PASE],[c for _,c in PASE]); lim=esrue[b]*sm((pr-yF[b]+cen[b][:,2]*.0)/.15); k=k*(1-lim*np.where(caida[b]<.80,1,.35)); q_=k>.03; idx=np.where(b)[0][q_]; b=np.zeros(len(cen),bool); b[idx]=True; k=k[q_]
    esce=np.maximum(0,(t-llega[b]))*.012*(.3+caida[b]); sale=np.maximum(0,t-va[b])
    P=cen[b]+nor[b]*((.012+.014*np.sin(cen[b][:,1]*9+cen[b][:,2]*7)*np.sin(cen[b][:,0]*8+cen[b][:,1]*4)+rad[b]*.25)*k*em)[:,None]; P[:,2]-=esce+sale*sale*5; P[:,0]+=sale*.6; P[:,2]=np.maximum(P[:,2],.01)
    la,lb=T['llantas']
    if la<t<lb:  # el cepillo arremolina la espuma de la llanta
        c,_=cepillo(t); d=P[:,1:]-np.array([c.y,c.z],np.float32); r=np.hypot(d[:,0],d[:,1]); w=np.exp(-(r/(.16*em))**2)*(P[:,0]>c.x-.3); ang=np.arctan2(d[:,1],d[:,0])+t*20; P[:,0]+=w*.05*em; P[:,1]+=np.cos(ang)*w*.035; P[:,2]+=np.sin(ang)*w*.035
    r_=rad[b]*k; nv=len(IV); vs=(IV[None]*r_[:,None,None]*np.array([1,1,.9],np.float32)+P[:,None]).reshape(-1,3).astype(np.float32)
    fs_=(IF[None]+(np.arange(len(P))*nv)[:,None,None]).reshape(-1); nF=len(fs_)//3
    if not nF: return
    fm.vertices.add(len(vs)); fm.vertices.foreach_set('co',vs.ravel()); fm.loops.add(len(fs_)); fm.loops.foreach_set('vertex_index',fs_.astype(np.int32)); fm.polygons.add(nF); fm.polygons.foreach_set('loop_start',np.arange(0,nF*3,3,dtype=np.int32)); fm.update(calc_edges=True); fm.shade_smooth()
# ── Agua a presión ──
agua=simple('Agua',Base_Color=(.8,.93,1,1),Roughness=.05,Transmission_Weight=.5,Emission_Color=(.75,.9,1,1),Emission_Strength=.35)
gota=D.meshes.new('gota'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bm.to_mesh(gota); gota.materials.append(agua)
for ti,ini,fin,n in GOT:
    q=link(D.objects.new('g',gota)); vuelo=random.uniform(.10,.2); dv=(fin-ini).normalized(); q.rotation_mode='QUATERNION'; q.rotation_quaternion=dv.to_track_quat('Z','Y'); r=random.uniform(.003,.0075)*(.75 if MOTO else 1); q.scale=(r,r,r*random.uniform(9,18)); f=lambda t:t*FPS
    q.hide_render=True; q.keyframe_insert('hide_render',frame=0); q.hide_render=False; q.keyframe_insert('hide_render',frame=int(f(ti)))
    q.location=ini; q.keyframe_insert('location',frame=f(ti)); q.location=fin; q.keyframe_insert('location',frame=f(ti+vuelo))
    reb=fin+Vector((random.uniform(.05,.55),random.uniform(-.35,.35),random.uniform(.05,.45)))*(.7 if MOTO else 1); q.location=reb; q.keyframe_insert('location',frame=f(ti+vuelo+.16)); q.scale=(r*1.2,)*3; q.keyframe_insert('scale',frame=f(ti+vuelo+.05)); q.scale=(r,r,r*13); q.keyframe_insert('scale',frame=f(ti+vuelo))
    q.location=reb+Vector((.1,0,-.55)); q.keyframe_insert('location',frame=f(ti+vuelo+.42)); q.hide_render=True; q.keyframe_insert('hide_render',frame=int(f(ti+vuelo+.42)))
negro=simple('Negro',Base_Color=hexa('#17181b'),Roughness=.35); azul=simple('AzulMate',Base_Color=hexa('#2b7fb8'),Roughness=.3,Coat_Weight=.6); cromo=simple('Cromo',Base_Color=(.9,.9,.92,1),Metallic=1.0,Roughness=.12)
def cil(n,r1,r2,h,mat,verts=40,padre=None,loc=(0,0,0)):
    me=D.meshes.new(n); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=verts,radius1=r1,radius2=r2,depth=h); bm.to_mesh(me); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=len(p.vertices)==4
    o=link(D.objects.new(n,me)); o.parent=padre; o.location=loc; return o
pist=link(D.objects.new('Pistola',None))
for (r1,r2,h,z,m) in ((.018,.018,1.0,-.5,cromo),(.032,.024,.12,0.03,negro),(.04,.04,.3,-1.1,azul)): cil('p',r1,r2,h,m,padre=pist,loc=(0,0,z))
pist.rotation_mode='QUATERNION'; pist.rotation_quaternion=(Vector((.55 if not MOTO else 0,.3,.6))-Vector((GX,0,GZ))).to_track_quat('Z','Y')
fuera=Vector((4.4,-1.2,3.6)); g_=lambda t:Vector((GX+.02,ypos(t)-.31,GZ+.01))
for t,l in ((0,fuera),(G0-.4,fuera),(G0-.02,g_(G0)),(G1,g_(G1)),(G1+.4,fuera)): key(pist,'location',t,l)
# ── Cepillo de llantas ──
cep=link(D.objects.new('Cepillo',None)); gir=link(D.objects.new('gir',None)); gir.parent=cep; gir.rotation_mode='XYZ'
cerda=simple('Cerda',Base_Color=hexa('#e8b21c'),Roughness=.7)
cil('disco',.085,.085,.03,azul,padre=gir,loc=(0,0,.075)); cil('eje',.022,.022,.14,cromo,padre=gir,loc=(0,0,.15))
cb=bmesh.new()
for i in range(420):
    a=i*2.39996; r=.082*math.sqrt((i+.5)/420); x,y=r*math.cos(a),r*math.sin(a); m=Matrix.Translation((x*1.08,y*1.08,.03))@Matrix.Rotation(r*2.5,4,Vector((-y,x,0)) if r else Vector((1,0,0))); bmesh.ops.create_cone(cb,segments=4,radius1=.0026,radius2=.0026,depth=.07,matrix=m)
me=D.meshes.new('cerdas'); cb.to_mesh(me); me.materials.append(cerda); o=link(D.objects.new('cerdas',me)); o.parent=gir
o=cil('mango',.03,.036,.42,negro,padre=cep,loc=(.0,0,.30)); o.rotation_euler=(0,0,0)
cep.rotation_euler=(0,math.pi/2,0); cep.scale=(1.25*em,)*3
la,lb=T['llantas']; lm=(la+lb)/2; lejos=Vector((3.8,-3.2,2.6))
key(cep,'location',0,lejos); key(cep,'location',la-.35,lejos)
nk=36
for i in range(nk+1):
    t=la+(lb-la)*i/nk
    if abs(t-lm)<.09: continue
    c,_=cepillo(t); key(cep,'location',t,c)
key(cep,'location',lm,(cepillo(lm-.1)[0]+cepillo(lm+.1)[0])/2+Vector((.35,0,.1))); key(cep,'location',lb+.35,Vector((3.8,2.8,2.6)))
key(gir,'rotation_euler',la-.35,Euler((0,0,0))); key(gir,'rotation_euler',lb+.35,Euler((0,0,60)))
for ch in gir.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
    for kp in ch.keyframe_points: kp.interpolation='LINEAR'
# ── Aspiradoras: una por lado ──
mm=D.materials.new('mang'); nt=NT(mm); o=nt.n('ShaderNodeOutputMaterial'); p=nt.n('ShaderNodeBsdfPrincipled',Roughness=.4); p.inputs['Base Color'].default_value=hexa('#2b7fb8'); tc=nt.n('ShaderNodeTexCoord'); w=nt.n('ShaderNodeTexWave',Scale=22.0); w.bands_direction='X'; nt.l(tc.outputs['UV'],w.inputs['Vector']); bb=nt.n('ShaderNodeBump',Strength=1.0,Distance=.02); nt.l(w.outputs[0],bb.inputs['Height']); nt.l(bb.outputs[0],p.inputs['Normal']); nt.l(p.outputs[0],o.inputs[0])
mig=simple('Miga',Base_Color=hexa('#8a6a45'),Roughness=.9); mm2=D.meshes.new('miga'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=1,radius=1); bm.to_mesh(mm2); mm2.materials.append(mig)
def aspira(sillas,lado):
    boq=link(D.objects.new('Boquilla',None)); b=cil('b',.17,.045,.2,negro,4,boq,(0,0,.1)); b.data.transform(Matrix.Rotation(math.pi/4,4,'Z')); b.scale=(1.15,.42,1); cil('b2',.032,.032,.6,cromo,padre=boq,loc=(0,0,.48))
    cu=D.curves.new('mang','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.042; cu.bevel_resolution=6; sp=cu.splines.new('BEZIER'); sp.bezier_points.add(2)
    for bp,co in zip(sp.bezier_points,((0,0,.76),(.35,.3*lado,1.75),(.7,1.0*lado,3.6))): bp.co=co; bp.handle_left_type=bp.handle_right_type='AUTO'
    cu.materials.append(mm); m=link(D.objects.new('Manguera',cu)); m.parent=boq; boq.rotation_mode='XYZ'
    if MOTO: boq.scale=(.6,)*3
    a0,a1=T['asp']; d=(a1-a0)/len(sillas); arr=Vector((2.6,2*lado,3.4)); ruta=[(a0-.5,arr,(0,0,.5))]
    for i,s in enumerate(sillas):
        R=Matrix.Rotation(s['rz'],3,'Z'); L=lambda x,y,z:s['piso']+R@Vector((x,y,z)); t=a0+i*d; h=s['alto']; fo_=s['fondo']; r=s['rz']
        hz=.235 if VEH=='pickup' else .25 if VEH!='deportivo' else .24
        if MOTO: ruta+=[(t,L(0,-.2,.16),(.1,0,r)),(t+d*.25,L(.05,.0,.15),(.1,0,r)),(t+d*.5,L(-.04,.1,.17),(.1,0,r)),(t+d*.75,L(.04,-.1,.15),(.1,0,r)),(t+d*.95,L(0,.16,.2),(.1,0,r))]
        else: ruta+=[(t,L(-.12,-.24,hz),(.12,0,r)),(t+d*.22,L(.14,-.14,hz-.02),(.12,0,r)),(t+d*.42,L(-.1,-.04,hz-.01),(.1,0,r)),(t+d*.62,L(.05,-.02,hz+.25),(-.9,0,r)),(t+d*.86,L(-.03,.06,h*.8),(-.9,0,r))]
    ruta.append((a1+.4,arr,(0,0,.5)))
    for t,l,r in [(0,arr,(0,0,.5))]+ruta: key(boq,'location',t,l); key(boq,'rotation_euler',t,Euler(r))
    def pos(t):
        for (ta,la_,_),(tb,lb_,_) in zip(ruta,ruta[1:]):
            if ta<=t<=tb: return la_.lerp(lb_,(t-ta)/(tb-ta))
        return ruta[-1][1]
    for i,s in enumerate(sillas):
        t=a0+i*d
        for _ in range(60):
            q=link(D.objects.new('m',mm2)); tq=t+random.uniform(.05,d*.5); r=random.uniform(.004,.011)*(.7 if MOTO else 1); q.scale=(r,r*1.3,r*.8); f=pos(tq); s0=f+Vector((random.gauss(0,.11),random.gauss(0,.11),.005))*(.6 if MOTO else 1); s0.z=f.z+.006
            q.hide_render=True; q.keyframe_insert('hide_render',frame=0); q.location=s0; q.keyframe_insert('location',frame=T['sale'][1]*FPS+1); q.hide_render=False; q.keyframe_insert('hide_render',frame=int(T['sale'][1]*FPS+1)); q.keyframe_insert('location',frame=(tq-.12)*FPS); q.location=f+Vector((0,0,.06)); q.keyframe_insert('location',frame=tq*FPS); q.hide_render=True; q.keyframe_insert('hide_render',frame=int(tq*FPS)+1)
for lado in (1,-1):
    s=[x for x in SILLAS if x['piso'].y*lado>0]
    if s: aspira(s,lado)
if MOTO:  # banco para el asiento y caballete trasero
    b=cil('banco',.2,.2,.03,azul,padre=None,loc=(DEST[0][0],DEST[0][1],.285)); cil('pata',.03,.03,.27,cromo,loc=(DEST[0][0],DEST[0][1],.135)); cil('base',.17,.17,.02,negro,loc=(DEST[0][0],DEST[0][1],.01))
    yr,zr=RU[1][1],RU[1][2]
    def barra(a,b,r=.014,mat=cromo):
        a,b=Vector(a),Vector(b); c=cil('barra',r,r,(b-a).length,mat); c.location=(a+b)/2; c.rotation_mode='QUATERNION'; c.rotation_quaternion=(b-a).to_track_quat('Z','Y')
    for s in (1,-1): barra((.17*s,yr,zr),(.2*s,yr+.12,.02)); barra((.2*s,yr+.12,.02),(.2*s,yr+.5,.05))
    barra((-.2,yr+.5,.05),(.2,yr+.5,.05)); barra((-.2,yr+.12,.02),(.2,yr+.12,.02))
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
# ── Cámara: costado → acercamiento a las llantas → tres cuartos ──
cam=D.cameras.new('c'); cam.lens=40; cam.dof.use_dof=True; cam.dof.aperture_fstop=5.0; co=link(D.objects.new('cam',cam)); S.camera=co
mira=link(D.objects.new('mira',None)); cam.dof.focus_object=mira; tc=co.constraints.new('TRACK_TO'); tc.target=mira; tc.track_axis='TRACK_NEGATIVE_Z'; tc.up_axis='UP_Y'
r0,r1=RU; big=.35 if VEH=='pickup' else 0
if MOTO: TOMAS=[(0,-22,3.9,1.35,(.2,.1,.5)),(3.6,-8,3.9,1.4,(.35,.2,.48)),(6.0,0,3.6,1.3,(.4,.25,.46)),(8.6,-32,3.9,1.2,(.05,.0,.5)),(10.0,-40,3.7,1.1,(0,0,.48)),(10.35,-34,2.3,.7,(r0[0],r0[1]+.12,r0[2])),(10.85,-30,2.25,.7,(r0[0],r0[1]+.12,r0[2])),(11.3,-24,2.4,.72,(r1[0],r1[1]-.12,r1[2])),(11.8,-22,2.4,.75,(r1[0],r1[1]-.12,r1[2])),(12.4,-40,3.9,1.15,(0,0,.48)),(14.2,-45,3.8,1.1,(0,0,.48)),(16,-36,3.7,1.2,(0,0,.48))]
else: TOMAS=[(0,-14,7.7+big,2.2,(.5,.05,.62)),(3.6,2,7.9+big,2.55,(.8,.0,.55)),(6.0,8,7.5+big,2.4,(.9,.0,.55)),(8.6,-28,7.2+big,2.0,(.4,-.05,.6)),(10.0,-41,6.8+big,1.75,(.42,-.12,.6)),(10.35,-32,4.0,1.0,(r0[0],r0[1]+.25,r0[2]+.08)),(10.85,-28,3.9,1.0,(r0[0],r0[1]+.25,r0[2]+.08)),(11.3,-22,4.1,1.0,(r1[0],r1[1]-.2,r1[2]+.08)),(11.8,-20,4.1,1.05,(r1[0],r1[1]-.2,r1[2]+.08)),(12.4,-42,6.9+big,1.8,(.42,-.12,.58)),(14.2,-47,6.6+big,1.6,(.42,-.12,.55)),(16,-37,6.7+big,1.75,(.42,-.12,.55))]
def toma(t):
    for a,b in zip(TOMAS,TOMAS[1:]):
        if a[0]<=t<=b[0]:
            u=(t-a[0])/(b[0]-a[0]); u=u*u*(3-2*u); m=lambda x,y:x+(y-x)*u; az=math.radians(m(a[1],b[1])); c=Vector([m(float(x),float(y)) for x,y in zip(a[4],b[4])]); r=m(a[2],b[2]); return Vector((c.x+r*math.cos(az),c.y+r*math.sin(az),m(a[3],b[3]))),c
for k in range(0,N+1,3):
    p,c=toma(min(k/FPS,DUR)); co.location=p; co.keyframe_insert('location',frame=k); mira.location=c; mira.keyframe_insert('location',frame=k)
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
