import sys, json, pathlib, re

def offline(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('Network disabled')

sys.addaudithook(offline)
root = pathlib.Path(__file__).parent

def translate(text, pair):
    import ctranslate2
    import sentencepiece
    directory = next(root.glob('translate-' + pair + '*'))
    tokenizer = sentencepiece.SentencePieceProcessor(model_file=str(directory/'sentencepiece.model'))
    translator = ctranslate2.Translator(str(directory/'model'), device='cpu', intra_threads=2)
    segments = re.split(r'(?<=[.!?。！？])\s+|\n+', text)
    tokens = [tokenizer.encode(s, out_type=str) for s in segments if s.strip()]
    chunks = [t[i:i+180] for t in tokens for i in range(0,len(t),180)]
    results = translator.translate_batch(chunks, beam_size=3, max_batch_size=4)
    output = ' '.join(tokenizer.decode(r.hypotheses[0]) for r in results).strip()
    if not output:
        raise ValueError('模型未返回译文')
    return output

try:
    text = json.load(sys.stdin.buffer)['text']
    print(json.dumps(dict(ok=True,translation=translate(translate(text,'es_en'),'en_zh'))))
except Exception as error:
    print(json.dumps(dict(ok=False,error=str(error))))
    sys.exit(1)
