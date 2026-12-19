<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <b>Português</b> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Construtor de casas Three.js

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> Esta é uma tradução do [README em inglês](README.md). Se as duas versões divergirem, vale o README em inglês.

<!-- readme:intro -->
Um construtor de casas leve e de código aberto que roda inteiramente no navegador. Demarque o terreno, levante as paredes, acrescente andares, escadas e um telhado, mobilie cada cômodo e depois percorra a casa em primeira pessoa ou exporte a planta para impressão ou para programas de CAD. Use-o como jogo, construindo casas para clientes que se mudam e dão uma nota a elas, ou simplesmente construa a sua.

Sem servidor e sem conta: a sua casa fica salva no navegador, e para compartilhá-la basta enviar um link. O app está disponível em dez idiomas, incluindo este.

**[Abrir o app](https://ch-bas.github.io/threejs-sims-house-builder/)**

![O editor em 3D: uma casa mobiliada de dois andares ao entardecer, com as paredes recortadas, e um jardim com pátio, deck, lago e piscina](docs/images/editor-3d.png)

| | |
|---|---|
| ![A casa à noite com as luminárias acesas e moradores andando pela cozinha e pela sala de estar](docs/images/night.png) | ![Passeio em primeira pessoa pela casa, atravessando a sala de estar até as portas do jardim](docs/images/explore.png) |
| ![A planta 2D do térreo com cômodos, aberturas de portas, escadas, móveis e superfícies do jardim](docs/images/plan-2d.png) | ![A mesma casa em um celular, com a barra de ferramentas para toque e a faixa do catálogo](docs/images/phone.png) |

<!-- readme:features -->
## Recursos

- **Jogo ou construtor livre**: construa casas para clientes que se mudam, vivem um dia nelas e dão uma nota, ou simplesmente construa a sua.
- **Um edifício de verdade**: até quatro andares, escadas, uma planta retangular ou em L e um telhado plano, de duas águas ou de quatro águas.
- **Mobília**: um grande catálogo de móveis e decoração, seus próprios móveis, temas e modelos de cômodos.
- **3D e 2D**: edite em 3D ou na planta 2D, com encaixe, seleção múltipla e Desfazer para tudo.
- **Explorar**: percorra a casa em primeira pessoa enquanto os moradores cozinham, comem, dormem e saem para o jardim.
- **Luz e clima**: hora do dia com sombras do sol, céu noturno e luminárias, chuva e neve.
- **Salvar e compartilhar**: salvamento automático, uma biblioteca de casas, links de compartilhamento, pontos de restauração e backups.
- **Exportação**: imagens PNG, modelos GLB, plantas em SVG e DXF, impressão em escala e RA no celular.

<!-- readme:run -->
## Como rodar

Você precisa do Node.js 22.22.2 ou mais recente no Node 22, 24.15 ou mais recente no Node 24, ou Node 26 e posteriores.

```bash
npm install
npm run dev
```

O build de produção é uma pasta de arquivos estáticos em `out/`:

```bash
npm run build
npm start
```

<!-- readme:docs -->
## Documentação

O guia do usuário é a [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) (em inglês). O que cada versão trouxe está no [changelog](CHANGELOG.md). Quem quiser contribuir encontra a organização dos módulos em [docs/architecture.md](docs/architecture.md) e o restante em [CONTRIBUTING.md](CONTRIBUTING.md).

<!-- readme:privacy -->
## Privacidade

O site público conta as visitas de forma anônima com o [GoatCounter](https://www.goatcounter.com/): sem cookies, nada que identifique você e nunca a sua casa ou o link de compartilhamento. Para desativar, desmarque **Contagem de uso anônima** em **Armazenamento e backup**.

<!-- readme:license -->
## Licença

[MIT](LICENSE). As licenças de terceiros estão listadas em [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt).

Pessoas: avatares do Microsoft Rocketbox (Licença MIT, Copyright (c) 2020 Microsoft), convertidos com [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Este projeto não é afiliado à Microsoft.
