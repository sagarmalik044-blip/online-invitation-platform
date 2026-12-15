from PIL import features
print("raqm:", features.check("raqm"))
print("freetype2:", features.check("freetype2"))
print("harfbuzz:", features.version("harfbuzz"))
print("fribidi:", features.version("fribidi"))
