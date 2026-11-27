# Jornada Maya — A Lenda do Jaguar Rei

Jogo de plataforma 2D em pixel art (estilo "Mario World") ambientado em ruínas maias.
O herói é o **caçador de chapéu**, que anda, corre, pula e ataca com o **chicote**.
Inimigos: **caveira**, **guerreiro (índio)** que arremessa lanças e **onça** que dá botes.
5 fases + chefe final (o **Jaguar Rei**).

## Fases
1. Trilha da Selva
2. Rio das Pontes (pontes de corda, rio, plataformas móveis)
3. Ruínas Antigas (espinhos, plataformas que caem)
4. Selva ao Entardecer (pôr do sol, vaga-lumes)
5. Templo do Jaguar Rei (interior escuro com tochas + chefe)

## Controles
| Ação | Toque (Android) | Controle (8BitDo, Xbox, PS…) | Teclado |
|---|---|---|---|
| Andar | ◀ ▶ | D-pad ou analógico | Setas / A D |
| Correr | segurar **CHICOTE** enquanto anda | segurar botão da esquerda/cima (ou L/R) | segurar X / Shift |
| Pular (segure para ir mais alto) | **PULAR** | botão de baixo ou da direita | Z / Espaço |
| Chicote | **CHICOTE** | botão da esquerda/cima, L, R, gatilhos | X / Shift |
| Pausa | botão ‖ / Voltar | Start / Select | Enter / Esc |

Controle Bluetooth: pareie o 8BitDo no celular (modo **Android/X-input**: segure **START + B**
para ligar; ou o modo D-input), abra o jogo e aperte qualquer botão. Aparece
"CONTROLE CONECTADO" e os botões de toque somem (voltam ao tocar na tela).

Pule na cabeça dos inimigos ou use o chicote. Bata nos blocos dourados por baixo
(moedas e ídolo dourado = +1 coração máximo). O chicote também quebra blocos rachados
e destrói lanças/pedras. A cada 100 moedas ganha 1 vida. Os totens são checkpoints.

## Android (10 ou superior)
O jogo é HTML5 Canvas embalado num app Android (WebView em tela cheia, paisagem).
O APK é gerado automaticamente pelo GitHub Actions a cada push:
**Actions → Build APK → artefato `JornadaMaya-apk`** (contém `JornadaMaya.apk`).
Para instalar, copie o APK para o celular e permita "instalar apps desconhecidos".

Build local (precisa do Android SDK):
```
./gradlew assembleRelease
```

## Rodar no navegador
```
python3 -m http.server --directory app/src/main/assets/www 8000
```
e abra http://localhost:8000

## Estrutura
- `app/src/main/assets/www/` — o jogo (JS puro, sem dependências)
  - `js/core.js` entrada (toque/teclado), partículas, utilidades
  - `js/world.js` tiles, parallax, decoração
  - `js/entities.js` herói, inimigos, itens, plataformas, chefe
  - `js/levels.js` as 5 fases
  - `js/audio.js` efeitos e músicas sintetizados (WebAudio)
  - `js/main.js` telas, mapa, HUD, transições
- `app/src/main/java/.../MainActivity.java` — WebView em tela cheia
- `tools/extract_assets.py` — recorta os sprites das artes originais
