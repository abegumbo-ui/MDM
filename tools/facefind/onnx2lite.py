"""Turns OpenCV's YuNet face finder (ONNX, MIT) into a .tflite with a fixed input, without TensorFlow. usage: onnx2lite.py in.onnx out.tflite size"""
import sys, struct, numpy as np, flatbuffers
from ai_edge_litert import schema_py_generated as S
src, dst, N = sys.argv[1], sys.argv[2], int(sys.argv[3])
def var(b,i):
    r=s=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if c<128: return r,i
def msg(b):
    i=0; o=[]
    while i<len(b):
        k,i=var(b,i); f,t=k>>3,k&7
        if t==0: v,i=var(b,i)
        elif t==2: n,i=var(b,i); v=b[i:i+n]; i+=n
        elif t==5: v=b[i:i+4]; i+=4
        else: v=b[i:i+8]; i+=8
        o.append((f,v))
    return o
def ints(v):
    if isinstance(v,int): return [v]
    o=[]; i=0
    while i<len(v): x,i=var(v,i); o.append(x)
    return o
g=msg(dict((f,v) for f,v in msg(open(src,'rb').read()) if f==7)[7])
W={}
for f,v in g:
    if f==5:
        m=msg(v); dims=[x for a,b in m if a==1 for x in ints(b)]; ty=[b for a,b in m if a==2][0]; name=[b for a,b in m if a==8][0].decode(); raw=[b for a,b in m if a==9]
        if ty==1: W[name]=(np.frombuffer(raw[0],'<f4') if raw else np.array([x for a,b in m if a==4 for x in np.frombuffer(b,'<f4')],'f4')).reshape(dims)
nodes=[]
for f,v in g:
    if f==1:
        m=msg(v); at={}
        for a,b in m:
            if a==5:
                q=msg(b); at[[y for x,y in q if x==1][0].decode()]=[z for x,y in q if x==8 for z in ints(y)] or [y for x,y in q if x==3]
        nodes.append(([b for a,b in m if a==4][0].decode(),[b.decode() for a,b in m if a==1],[b.decode() for a,b in m if a==2],at))
B=S.BuiltinOperator; M=S.ModelT(); M.version=3; M.description=b'YuNet 2023mar'; M.buffers=[S.BufferT()]; G=S.SubGraphT(); G.tensors=[]; G.operators=[]; M.operatorCodes=[]; codes={}
def tensor(name,shape,data=None,ty=S.TensorType.FLOAT32):
    t=S.TensorT(); t.name=name.encode(); t.shape=np.array(shape,'i4'); t.type=ty; t.buffer=0
    if data is not None:
        b=S.BufferT(); b.data=np.frombuffer(data.tobytes(),'u1'); M.buffers.append(b); t.buffer=len(M.buffers)-1
    G.tensors.append(t); return len(G.tensors)-1
def op(code,ins,out,shape,opt=None,kind=0,ver=1):
    if code not in codes:
        c=S.OperatorCodeT(); c.builtinCode=code; c.deprecatedBuiltinCode=code; c.version=ver; M.operatorCodes.append(c); codes[code]=len(M.operatorCodes)-1
    o=S.OperatorT(); o.opcodeIndex=codes[code]; o.inputs=np.array(ins,'i4'); i=tensor(out,shape); o.outputs=np.array([i],'i4'); o.builtinOptions=opt; o.builtinOptionsType=kind; G.operators.append(o); return i
T={'input':(tensor('input',[1,N,N,3]),[1,N,N,3])}; G.inputs=np.array([0],'i4'); O=S.BuiltinOptions; relu={}
for i,(t,a,b,at) in enumerate(nodes):
    if t=='Relu': relu[a[0]]=b[0]
used={}
for t,a,b,at in nodes:
    for x in a: used[x]=used.get(x,0)+1
for t,a,b,at in nodes:
    x,sh=T[a[0]] if a[0] in T else (None,None); y=b[0]
    if t=='Conv':
        w=W[a[1]]; bias=W[a[2]]; k=w.shape[2]; st=at.get('strides',[1])[0]; p=at.get('pads',[0])[0]; grp=at.get('group',[1])[0]; pad=S.Padding.VALID
        if p and st==1: pad=S.Padding.SAME
        elif p:
            sh=[1,sh[1]+2*p,sh[2]+2*p,sh[3]]; x=op(B.PAD,[x,tensor(y+'_pads',[4,2],np.array([[0,0],[p,p],[p,p],[0,0]],'i4'),S.TensorType.INT32)],y+'_pad',sh,S.PadOptionsT(),O.PadOptions)
        h=sh[1] if pad==S.Padding.SAME else (sh[1]-k)//st+1; act=S.ActivationFunctionType.NONE; out=y
        if y in relu and used[y]==1: act=S.ActivationFunctionType.RELU; out=relu[y]
        if grp==1:
            c=S.Conv2DOptionsT(); wt=tensor(a[1],[w.shape[0],k,k,w.shape[1]],np.ascontiguousarray(w.transpose(0,2,3,1))); code,kd=B.CONV_2D,O.Conv2DOptions
        else:
            assert grp==w.shape[0] and w.shape[1]==1; c=S.DepthwiseConv2DOptionsT(); c.depthMultiplier=1; wt=tensor(a[1],[1,k,k,w.shape[0]],np.ascontiguousarray(w.transpose(1,2,3,0))); code,kd=B.DEPTHWISE_CONV_2D,O.DepthwiseConv2DOptions
        c.padding=pad; c.strideW=c.strideH=st; c.dilationWFactor=c.dilationHFactor=1; c.fusedActivationFunction=act; osh=[1,h,h,w.shape[0]]; T[out]=(op(code,[x,wt,tensor(a[2],[len(bias)],bias)],out,osh,c,kd),osh)
    elif t=='Relu':
        if y not in T: T[y]=(op(B.RELU,[x],y,sh),sh)
    elif t=='MaxPool':
        c=S.Pool2DOptionsT(); c.padding=S.Padding.VALID; c.strideW=c.strideH=2; c.filterWidth=c.filterHeight=2; c.fusedActivationFunction=0; assert at['kernel_shape']==[2,2] and not any(at.get('pads',[0])); osh=[1,sh[1]//2,sh[2]//2,sh[3]]; T[y]=(op(B.MAX_POOL_2D,[x],y,osh,c,O.Pool2DOptions),osh)
    elif t=='Resize':
        osh=[1,sh[1]*2,sh[2]*2,sh[3]]; T[y]=(op(B.RESIZE_NEAREST_NEIGHBOR,[x,tensor(y+'_size',[2],np.array(osh[1:3],'i4'),S.TensorType.INT32)],y,osh,S.ResizeNearestNeighborOptionsT(),O.ResizeNearestNeighborOptions),osh)
    elif t=='Add':
        c=S.AddOptionsT(); c.fusedActivationFunction=0; T[y]=(op(B.ADD,[x,T[a[1]][0]],y,sh,c,O.AddOptions),sh)
    elif t=='Transpose': assert at['perm']==[0,2,3,1]; T[y]=T[a[0]]
    elif t=='Reshape':
        osh=[1,sh[1]*sh[2],sh[3]]; c=S.ReshapeOptionsT(); c.newShape=np.array(osh,'i4'); T[y]=(op(B.RESHAPE,[x,tensor(y+'_shape',[3],np.array(osh,'i4'),S.TensorType.INT32)],y,osh,c,O.ReshapeOptions),osh)
    elif t=='Sigmoid': T[y]=(op(B.LOGISTIC,[x],y,sh),sh)
    else: raise SystemExit('unknown '+t)
G.outputs=np.array([T[f'{n}_{s}'][0] for n in ('cls','obj','bbox') for s in (8,16,32)],'i4'); M.subgraphs=[G]; fb=flatbuffers.Builder(1<<20); fb.Finish(M.Pack(fb),b'TFL3'); open(dst,'wb').write(fb.Output()); print('written',dst,len(fb.Output()),'ops',len(G.operators))
