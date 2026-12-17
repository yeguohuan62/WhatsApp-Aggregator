import json
import sys

def main():
    try:
        import argostranslate.translate
        payload = json.loads(sys.stdin.read() or "{}")
        text = payload.get("text", "")
        if not isinstance(text, str) or not text.strip() or len(text) > 5000:
            raise ValueError("消息文本无效")
        # The installer provides two model packages, so translate through English explicitly.
        english = argostranslate.translate.translate(text, "es", "en")
        if not english or not english.strip():
            raise RuntimeError("西班牙语到英语的本地模型没有返回结果")
        translated = argostranslate.translate.translate(english, "en", "zh")
        if not translated or not translated.strip():
            raise RuntimeError("英语到中文的本地模型没有返回结果")
        print(json.dumps({"ok": True, "translation": translated}, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        sys.exit(1)

if __name__ == "__main__":
    main()
