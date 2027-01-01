# Marcapáginas

`teje.py` hace en Blender el marcapáginas de ganchillo de la taza y el librito (en milímetros,
punto a punto). `foto.py` le hace fotos:

    python -m venv bl && bl/Scripts/python -m pip install "bpy==4.5.*" numpy --extra-index-url https://download.blender.org/pypi/
    bl/Scripts/python foto.py taza|taza2|libro|todo|puesto salida.png 1100 96

Hace falta Python 3.11 y lanzarlo desde esta carpeta.

`hornea.py` saca la versión ligera que usa la app (malla y dos texturas):

    bl/Scripts/python hornea.py ../../src/screens/marcapaginas/taza

Los que se pueden elegir están en `src/screens/marcapaginas/catalogo.js`; `fisicas`
dice si se balancea al girar el libro (los de cartón, no).
