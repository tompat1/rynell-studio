# Usage: python make-realesr.py realesr-general-x4v3.pth realesr-general-wdn-x4v3.pth ../files/realesr.onnx   (needs numpy and onnx)
# The .pth files: https://github.com/xinntao/Real-ESRGAN/releases/tag/v0.2.5.0
# Builds realesr.onnx from the two official weight files, half and half, as Real-ESRGAN's own script does by default (-dn 0.5).
import sys, zipfile, pickle, io, collections, numpy as np, onnx
from onnx import helper as h, numpy_helper as nh, TensorProto as T
def load(path):
    z = zipfile.ZipFile(path); root = next(n for n in z.namelist() if n.endswith('data.pkl'))[:-len('data.pkl')]
    class U(pickle.Unpickler):
        def find_class(self, m, n):
            if (m, n) == ('collections', 'OrderedDict'): return collections.OrderedDict
            if (m, n) == ('torch._utils', '_rebuild_tensor_v2'):
                return lambda s, off, size, stride, *a: np.lib.stride_tricks.as_strided(s[off:], size, [x * s.itemsize for x in stride]).copy()
            if m == 'torch' and n == 'FloatStorage': return np.float32
            raise pickle.UnpicklingError(f'{m}.{n}')
        def persistent_load(self, pid): return np.frombuffer(z.read(f'{root}data/{pid[2]}'), pid[1])
    return U(io.BytesIO(z.read(root + 'data.pkl'))).load()['params']
a, b = load(sys.argv[1]), load(sys.argv[2])
assert a.keys() == b.keys()
w = {k: a[k] * .5 + b[k] * .5 for k in a}
last = max(int(k.split('.')[1]) for k in w)
nodes, init, x = [h.make_node('Cast', ['image'], ['image16'], to=T.FLOAT16)], [], 'image16'
def const(name, v): init.append(nh.from_array(np.asarray(v, np.float16), name)); return name
for i in range(last + 1):
    p = w[f'body.{i}.weight']
    if p.ndim == 4:
        nodes.append(h.make_node('Conv', [x, const(f'w{i}', p), const(f'b{i}', w[f'body.{i}.bias'])], [f'c{i}'], kernel_shape=[3, 3], pads=[1] * 4)); x = f'c{i}'
    else:
        nodes.append(h.make_node('PRelu', [x, const(f's{i}', p.reshape(-1, 1, 1))], [f'a{i}'])); x = f'a{i}'
rep = np.zeros((48, 3, 1, 1), np.float32)
for c in range(48): rep[c, c // 16] = 1   # the picture itself, each pixel as 4 x 4
nodes += [h.make_node('Conv', ['image16', const('rep', rep)], ['same'], kernel_shape=[1, 1]), h.make_node('Add', [x, 'same'], ['sum']),
          h.make_node('DepthToSpace', ['sum'], ['big16'], blocksize=4, mode='CRD'),
          h.make_node('Cast', ['big16'], ['big'], to=T.FLOAT)]  # inside it counts with half precision: smaller, and faster on a graphics chip
g = h.make_graph(nodes, 'realesr-general-x4v3', [h.make_tensor_value_info('image', T.FLOAT, [1, 3, 'h', 'w'])], [h.make_tensor_value_info('big', T.FLOAT, [1, 3, 'H', 'W'])], init)
m = h.make_model(g, opset_imports=[h.make_opsetid('', 17)], ir_version=8); onnx.checker.check_model(m); onnx.save(m, sys.argv[3]); print('layers', last + 1, sum(v.size for v in w.values()), 'numbers')
