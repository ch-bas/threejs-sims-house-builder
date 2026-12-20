<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <b>Español</b> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Constructor de casas Three.js

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> Esta es una traducción del [README en inglés](README.md). Si difieren, prevalece la versión en inglés.

<!-- readme:intro -->
Un constructor de casas ligero y de código abierto que funciona por completo en el navegador. Delimita un terreno, levanta paredes, añade plantas, escaleras y un tejado, amuebla cada habitación y luego recorre la casa en primera persona o exporta el plano para imprimirlo o llevarlo a CAD. Juega construyendo casas para clientes que se mudan a ellas y las valoran, o simplemente construye la tuya.

Sin servidor y sin cuenta: tu casa se guarda en tu navegador y la compartes enviando un enlace. La aplicación habla diez idiomas, entre ellos el español.

**[Abrir la aplicación](https://ch-bas.github.io/threejs-sims-house-builder/)**

![El editor en 3D: una casa amueblada de dos plantas a la hora dorada, con las paredes recortadas, y un jardín con patio, tarima, estanque y piscina](docs/images/editor-3d.png)

| | |
|---|---|
| ![La casa de noche con las lámparas encendidas y los residentes caminando por la cocina y el salón](docs/images/night.png) | ![Recorriendo la casa en primera persona, a través del salón hacia las puertas del jardín](docs/images/explore.png) |
| ![El plano 2D de la planta baja con habitaciones, aperturas de las puertas, escaleras, muebles y superficies del jardín](docs/images/plan-2d.png) | ![La misma casa en un teléfono, con la barra táctil y la tira del catálogo](docs/images/phone.png) |

<!-- readme:features -->
## Funciones

- **Juego o constructor de casas**: construye casas para clientes que se mudan, viven un día en ellas y las valoran, o simplemente construye la tuya.
- **Un edificio de verdad**: hasta cuatro plantas, escaleras, una casa rectangular o en forma de L y un tejado plano, a dos aguas o a cuatro aguas.
- **Amueblar**: un gran catálogo de muebles y decoración, tus propios muebles, temas y plantillas de habitaciones.
- **3D y 2D**: edita en 3D o en el plano 2D, con ajuste automático, selección múltiple y la posibilidad de deshacerlo todo.
- **Explorar**: recorre la casa en primera persona mientras sus residentes cocinan, comen, duermen y salen al jardín.
- **Luz y clima**: hora del día con sombras del sol, cielo nocturno y lámparas, lluvia y nieve.
- **Guardar y compartir**: guardado automático, una biblioteca de casas, enlaces compartidos, puntos de restauración y copias de seguridad.
- **Exportar**: imágenes PNG, modelos GLB, planos en SVG y DXF, impresión a escala y AR en teléfonos.

<!-- readme:run -->
## Cómo ejecutarlo

Necesitas Node.js 22.22.2 o posterior en Node 22, 24.15 o posterior en Node 24, o Node 26 y posteriores.

```bash
npm install
npm run dev
```

La compilación de producción genera una carpeta de archivos estáticos en `out/`:

```bash
npm run build
npm start
```

<!-- readme:docs -->
## Documentación

La guía de uso es la [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) (en inglés). Lo que añadió cada versión está en el [registro de cambios](CHANGELOG.md). Si quieres contribuir, encontrarás la organización de los módulos en [docs/architecture.md](docs/architecture.md) y todo lo demás en [CONTRIBUTING.md](CONTRIBUTING.md).

<!-- readme:privacy -->
## Privacidad

El sitio público cuenta las visitas de forma anónima con [GoatCounter](https://www.goatcounter.com/): sin cookies, nada que te identifique y nunca tu casa ni el enlace compartido. Para desactivarlo, desmarca **Recuento de uso anónimo** en **Almacenamiento y copia de seguridad**.

<!-- readme:license -->
## Licencia

[MIT](LICENSE). Las licencias de terceros se enumeran en [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt).

Personas: avatares de Microsoft Rocketbox (licencia MIT, Copyright (c) 2020 Microsoft), convertidos con [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Este proyecto no está afiliado a Microsoft.
