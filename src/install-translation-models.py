import argostranslate.package
import argostranslate.translate

argostranslate.package.update_package_index()
packages = argostranslate.package.get_available_packages()

for source, target in [("es", "en"), ("en", "zh")]:
    installed = {language.code: language for language in argostranslate.translate.get_installed_languages()}
    if source in installed and target in installed and installed[source].get_translation(installed[target]):
        continue
    matches = [package for package in packages if package.from_code == source and package.to_code == target]
    if not matches:
        raise RuntimeError("Missing translation model: {} -> {}".format(source, target))
    argostranslate.package.install_from_path(matches[0].download())

print("OK")
