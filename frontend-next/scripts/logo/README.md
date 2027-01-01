# El logo

- `perrito.png`: el de ahora (desde el 2027-01-01), tal como lo pasó Wander.
- `huella/`: el anterior, la huella con el libro, con los archivos que había en
  `public/icons/`. Para volver a él: copiarlos allí y pasar `scripts/splash.py`.

Si cambia el dibujo: `python scripts/iconos.py` y después `python scripts/splash.py`
(necesitan Pillow), y subir el `?v=` en todos los sitios que salen con `grep -rn '?v=' index.html vite.config.js src
public/kokito-sw.js`: sin eso, cada dispositivo sigue un tiempo con su copia del anterior.
