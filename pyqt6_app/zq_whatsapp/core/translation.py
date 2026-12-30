"""翻译服务接口，默认使用 Google Translate 公共接口。"""
import json
from urllib.parse import quote
from urllib.request import urlopen, Request

def translate_spanish_to_chinese(text: str, timeout: int = 8) -> str:
    if not text.strip():
        return ""
    url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=zh-CN&dt=t&q=" + quote(text)
    request = Request(url, headers={"User-Agent": "Zhuoziqiang-WhatsApp/1.0"})
    with urlopen(request, timeout=timeout) as response:
        data = json.loads(response.read().decode("utf-8"))
    return "".join(item[0] for item in data[0] if item and item[0])
