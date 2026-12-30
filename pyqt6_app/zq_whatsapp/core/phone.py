"""电话号码地区和时区解析。"""
try:
    import phonenumbers
    from phonenumbers import geocoder, timezone
except ImportError:
    phonenumbers = None

def parse_phone(value: str) -> dict:
    if not phonenumbers:
        return {"number": value, "region": "", "zones": []}
    parsed = phonenumbers.parse(value, None)
    if not phonenumbers.is_possible_number(parsed):
        raise ValueError("电话号码格式无效")
    return {
        "number": phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164),
        "region": geocoder.description_for_number(parsed, "zh") or "",
        "zones": list(timezone.time_zones_for_number(parsed)),
    }
