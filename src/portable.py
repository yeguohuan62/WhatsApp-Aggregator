import sys, json, pathlib, re

def offline(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo'):
        raise RuntimeError('Network disabled')

sys.addaudithook(offline)
import os
os.chdir(pathlib.Path(__file__).resolve().parent)
root = pathlib.Path('.')

class Bpe:
    def __init__(self, directory, pair):
        from sacremoses import MosesTokenizer, MosesDetokenizer, MosesPunctNormalizer
        from subword_nmt.apply_bpe import BPE
        source, target = pair.split('_')
        self.token = MosesTokenizer(lang=source)
        self.norm = MosesPunctNormalizer(lang=source)
        self.detoken = MosesDetokenizer(lang=target)
        with (directory/'bpe.model').open(encoding='utf8') as stream:
            self.bpe = BPE(stream)

    def encode(self, text, out_type=str):
        return self.bpe.segment_tokens(self.token.tokenize(self.norm.normalize(text)))

    def decode(self, tokens):
        return self.detoken.detokenize(' '.join(tokens).replace('@@ ', '').split())

def translate(text, pair):
    import ctranslate2
    import sentencepiece
    directory = next(root.glob('translate-' + pair + '*'))
    if (directory/'bpe.model').exists():
        tokenizer = Bpe(directory, pair)
    else:
        tokenizer = sentencepiece.SentencePieceProcessor(model_proto=(directory/'sentencepiece.model').read_bytes())
    translator = ctranslate2.Translator(str(directory/'model'), device='cpu', intra_threads=2)
    segments = re.split(r'(?<=[.!?。！？])\s+|\n+', text)
    tokens = [tokenizer.encode(s, out_type=str) for s in segments if s.strip()]
    chunks = [t[i:i+180] for t in tokens for i in range(0,len(t),180)]
    results = translator.translate_batch(chunks, beam_size=3, max_batch_size=4)
    output = ' '.join(tokenizer.decode(r.hypotheses[0]) for r in results).strip()
    if not output:
        raise ValueError('模型未返回译文')
    return output.replace('▁', ' ').strip()

try:
    text = json.load(sys.stdin.buffer)['text']
    print(json.dumps(dict(ok=True,translation=translate(translate(text,'es_en'),'en_zh'))))
except Exception as error:
    print(json.dumps(dict(ok=False,error=str(error))))
    sys.exit(1)
