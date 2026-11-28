import sys, re, random
import pyarrow.parquet as pq
import opencc
cc = opencc.OpenCC('s2twp')
LIMIT = int(sys.argv[1])  # characters of CJK text to collect
CJK = re.compile(r'[一-鿿]')
split = re.compile(r'[。！？；\n]+')
out = open('wiki.txt', 'w')
total = 0
pf = pq.ParquetFile('wiki0.parquet')
for batch in pf.iter_batches(batch_size=500, columns=['text']):
    for text in batch.column(0).to_pylist():
        for s in split.split(text):
            s = s.strip()
            if len(s) < 6 or len(CJK.findall(s)) < 0.6 * len(s):
                continue
            s = cc.convert(s)
            out.write(s + '\n')
            total += len(s)
        if total >= LIMIT:
            break
    if total >= LIMIT:
        break
out.close()
print('chars', total)
