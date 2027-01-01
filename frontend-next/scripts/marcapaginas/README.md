# Marcapáginas

`teje.py` hace en Blender el marcapáginas de ganchillo de la taza y el librito (en milímetros,
punto a punto). `foto.py` le hace fotos:

    python -m venv bl && bl/Scripts/python -m pip install "bpy==4.5.*" numpy --extra-index-url https://download.blender.org/pypi/
    bl/Scripts/python foto.py taza|taza2|libro|todo|puesto salida.png 1100 96

Hace falta Python 3.11 y lanzarlo desde esta carpeta.
