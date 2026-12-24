"""Makes facekind.bin (read by FaceKind.java) from Intel's age-gender-recognition-retail-0013: only the man/woman part.

Model: https://storage.openvinotoolkit.org/repositories/open_model_zoo/2023.0/models_bin/1/age-gender-recognition-retail-0013/FP16/
(Open Model Zoo, Apache License 2.0). Usage: python pack.py <folder with the .xml and .bin> facekind.bin
"""
import glob, struct, sys
import xml.etree.ElementTree as ET

import numpy as np

xml = glob.glob(sys.argv[1] + "/*.xml")[0]
root, blob = ET.parse(xml).getroot(), open(xml[:-3] + "bin", "rb").read()
layers = {l.get("id"): l for l in root.find("layers")}
edges = {(e.get("to-layer"), e.get("to-port")): e.get("from-layer") for e in root.find("edges")}
ports = lambda l: [p.get("id") for p in l.find("input")]


def numbers(i):
    while layers[i].get("type") != "Const":
        i = edges[(i, ports(layers[i])[0])]
    d = layers[i].find("data")
    shape = [int(x) for x in d.get("shape").split(",")]
    return np.frombuffer(blob, "<f2", int(np.prod(shape)), int(d.get("offset"))).reshape(shape)


body, count = b"", 0
for l in layers.values():
    if l.get("type") != "Convolution" or l.get("name").startswith("age"):
        continue
    me = l.get("id")
    weights = numbers(edges[(me, ports(l)[1])])
    add = next(a for a in layers.values() if a.get("type") == "Add" and me in [edges.get((a.get("id"), p)) for p in ports(a)])
    bias = numbers(next(edges[(add.get("id"), p)] for p in ports(add) if edges[(add.get("id"), p)] != me)).ravel()
    pad = int(l.find("data").get("pads_begin").split(",")[0])
    body += struct.pack("<4i", weights.shape[0], weights.shape[1], weights.shape[2], pad) + weights.astype("<f2").tobytes() + bias.astype("<f2").tobytes()
    count += 1
open(sys.argv[2], "wb").write(b"LGFK" + struct.pack("<i", count) + body)
print(count, "layers,", 8 + len(body), "bytes")
