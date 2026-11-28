# 重建 bigram.json（上下文統計）

1. 語料
   - 中文維基百科（CC BY-SA 4.0）：Hugging Face `wikimedia/wikipedia` 的 `20231101.zh` 第 0 份 parquet，
     用 `extract-wiki.py 40000000` 取約 4000 萬字，並用 OpenCC `s2twp` 轉成台灣繁體用語
   - Mozilla Common Voice 台灣華語句子（CC0）：`common-voice/common-voice` repo 的 `server/data/zh-TW/*.txt`
   - 各留 1500 句當測試集，不放進統計
2. 統計：`node tools/build-bigram.mjs extension/bigram.json train-wiki.txt:1 train-cv.txt:20`
   （Common Voice 是口語，權重 ×20；預設保留 20 萬組字對，約 840KB）
3. 評估：`node test/eval.mjs [--no-context] test-cv.txt test-wiki.txt`

需要的 Python 套件：`pyarrow`、`opencc`。
