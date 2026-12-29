# Agrandit une image ×4 avec le modèle ESRGAN (paquet npm @upscalerjs/esrgan-thick, licence MIT), converti en ONNX.
import json,sys,os,numpy as np,onnx,onnxruntime as ort,time
from onnx import helper as h,numpy_helper as nh,TensorProto as TP
from PIL import Image
D='/tmp/sr/node_modules/@upscalerjs/esrgan-thick/models/x4/'; F='/tmp/sr/x4.onnx'
if not os.path.exists(F):
    j=json.load(open(D+'model.json')); m=j['weightsManifest'][0]; raw=b''.join(open(D+p,'rb').read() for p in m['paths']); W={};o=0
    for w in m['weights']: n=int(np.prod(w['shape'])); W[w['name']]=np.frombuffer(raw,'<f4',n,o).reshape(w['shape']); o+=4*n
    N=[];I=[]
    for l in j['modelTopology']['model_config']['config']['layers']:
        c=l['config'];n=c['name'];i=[x[0] for x in l['inbound_nodes'][0]] if l['inbound_nodes'] else []; k=l['class_name']
        if k=='InputLayer': inp=n; continue
        if k=='Conv2D':
            I+=[nh.from_array(np.ascontiguousarray(W[n+'/kernel'].transpose(3,2,0,1)),n+'_k'),nh.from_array(W[n+'/bias'].copy(),n+'_b')]; p=c['kernel_size'][0]//2
            N.append(h.make_node('Conv',i+[n+'_k',n+'_b'],[n],pads=[p]*4)); assert c['activation']=='linear'
        elif k=='Activation': N.append(h.make_node('Relu',i,[n])); assert c['activation']=='relu'
        elif k=='Concatenate': N.append(h.make_node('Concat',i,[n],axis=1))
        elif k=='Add':
            a=i[0]
            for q,b in enumerate(i[1:]): z=n if q==len(i)-2 else f'{n}_{q}'; N.append(h.make_node('Add',[a,b],[z])); a=z
        elif k=='MultiplyBeta': I.append(nh.from_array(np.float32(c['beta']).reshape(()),n+'_v')); N.append(h.make_node('Mul',i+[n+'_v'],[n]))
        else: N.append(h.make_node('DepthToSpace',i,[n],blocksize=4,mode='DCR'))
        out=n
    g=h.make_graph(N,'sr',[h.make_tensor_value_info(inp,TP.FLOAT,[1,3,None,None])],[h.make_tensor_value_info(out,TP.FLOAT,None)],I); onnx.save(h.make_model(g,opset_imports=[h.make_opsetid('',13)],ir_version=9),F)
s=ort.InferenceSession(F); im=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)/255; H,L=im.shape[:2]; P=128;B=16; r=np.zeros((H*4,L*4,3),np.float32); q=np.pad(im,((B,B),(B,B),(0,0)),'reflect'); t=time.time()
for y in range(0,H,P):
    for x in range(0,L,P):
        a=q[y:min(y+P,H)+2*B,x:min(x+P,L)+2*B]; z=s.run(None,{s.get_inputs()[0].name:a.transpose(2,0,1)[None]})[0][0].transpose(1,2,0)[B*4:-B*4,B*4:-B*4]; r[y*4:y*4+z.shape[0],x*4:x*4+z.shape[1]]=z
print(time.time()-t); Image.fromarray((r.clip(0,1)*255).astype(np.uint8)).save(sys.argv[2])
