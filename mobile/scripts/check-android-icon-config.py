"""Validate FAMIPAY package identities and seasonal launcher alias configuration."""
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

root = Path(__file__).resolve().parents[2]
gradle = (root / "mobile/android/app/build.gradle").read_text()
manifest = ET.parse(root / "mobile/android/app/src/main/AndroidManifest.xml").getroot()
android = "{http://schemas.android.com/apk/res/android}"

if 'applicationId "com.famipay.app"' not in gradle:
    raise SystemExit("Production applicationId must remain com.famipay.app")
if 'applicationIdSuffix ".preview"' not in gradle:
    raise SystemExit("Debug applicationId suffix must remain .preview")

expected = {
    "original": (".IconOriginalAlias", "true"),
    "christmas": (".IconChristmasAlias", "false"),
    "new_year": (".IconNewYearAlias", "false"),
    "ramadan": (".IconRamadanAlias", "false"),
    "eid": (".IconEidAlias", "false"),
    "chad_independence": (".IconChadIndependenceAlias", "false"),
}
aliases = manifest.findall(".//activity-alias")
actual = {}
for alias in aliases:
    name = alias.attrib.get(android + "name")
    if name not in {value[0] for value in expected.values()}:
        continue
    key = next(key for key, value in expected.items() if value[0] == name)
    icon = alias.attrib.get(android + "icon", "")
    expected_icon = "@mipmap/ic_launcher_" + key
    if icon != expected_icon:
        raise SystemExit(f"{key} alias icon mismatch: {icon}")
    actual[key] = (name, alias.attrib.get(android + "enabled"))
    actions = [node.attrib.get(android + "name") for node in alias.findall("./intent-filter/action")]
    categories = [node.attrib.get(android + "name") for node in alias.findall("./intent-filter/category")]
    if actions != ["android.intent.action.MAIN"] or categories != ["android.intent.category.LAUNCHER"]:
        raise SystemExit(f"{key} alias must be the launcher entry point")

if actual != expected:
    raise SystemExit(f"Seasonal alias configuration mismatch: expected {expected}, got {actual}")
if sum(value[1] == "true" for value in actual.values()) != 1:
    raise SystemExit("Exactly one seasonal launcher alias must be enabled initially")

print("Verified production package com.famipay.app and debug package com.famipay.app.preview")
print("Verified six seasonal launcher aliases with only the original enabled")
