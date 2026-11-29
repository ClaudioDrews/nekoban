# Nekoban

Mais um Sokoban — desta vez com o **Neko** empurrando as caixas.

*A mobile-first Sokoban for the browser, starring Neko, the classic desktop cat. Interface in Brazilian Portuguese.*

<p align="center">
  <img src="screenshots/menu.png" alt="Tela inicial do Nekoban" width="270">
  &nbsp;&nbsp;
  <img src="screenshots/jogo.png" alt="Neko numa fase do Microban" width="270">
</p>

Nekoban é o Sokoban de sempre: empurrar caixas até os alvos, sem poder puxar. Foi feito para jogar no celular, pelo navegador, com uma mão só. A diferença está no protagonista, o gato Neko dos velhos programas de desktop, e em alguns recursos de IA opcionais: um solver que dá dicas e resolve fases, um duelo contra a máquina e um gerador de temas.

## Como jogar

- **Offline:** baixe [`docs/nekoban-offline.html`](docs/nekoban-offline.html) (~5 MB) e abra com dois cliques. É um arquivo único, com todas as fases embutidas: funciona sem internet e sem servidor, e pode ser copiado ou enviado sozinho.
- **Online:** a pasta [`docs/`](docs/) é o site pronto. No GitHub, em *Settings → Pages*, escolha *Deploy from a branch*, branch `main`, pasta `/docs`. A versão de arquivo único também fica disponível no site, em `/nekoban-offline.html`.

Funciona em navegadores atuais (o catálogo é descompactado com `DecompressionStream`). Servido por HTTP, o jogo pode ser adicionado à tela inicial do celular.

## Recursos

- **Mais de 44 mil fases** de três coleções (borgar.net, sourcecode.se e Felix Schindler), agrupadas por coleção e pacote, da mais fácil à mais difícil (ou na ordem do autor).
- **Jornada:** o catálogo inteiro em ordem de dificuldade, retomando da primeira fase não concluída.
- **Busca** por nome da fase, da coleção ou pelo próprio desenho em ASCII.
- **Ficha da fase:** origem, em quantas coleções aparece e a dificuldade, quando a fonte informa.
- **Recordes e histórico:** melhores tempos, fases mais tentadas e últimas partidas.
- **Editor de fases** em ASCII (formato XSB), com as criações guardadas em *Minhas fases*.
- **Solver A\*** local: *Dica* sugere o próximo passo e *Resolver* mostra a solução completa com reprodução automática.
- **Temas:** seis prontos (Clássico, Neon, Candy, Espaço, Lava, Minimal) e a opção de gerar novos com IA.
- **Duelo com IA** em tela dividida: você contra o solver local ou contra um modelo de linguagem.
- **Controles para uma mão:** direcional, toque para andar, arrastar para empurrar, pinça para zoom. Animações, desfazer e refazer.

Todo o progresso fica no próprio navegador (`localStorage`). Não há servidor nem conta.

### Teclado

| Tecla | Ação |
| --- | --- |
| Setas / WASD | Mover |
| Z | Desfazer |
| Y | Refazer |
| R | Reiniciar a fase |

## Recursos de IA (opcionais)

Sem configurar nada, o jogo funciona inteiro: dicas, soluções e o adversário do duelo usam o solver A* local.

Com uma chave da [OpenRouter](https://openrouter.ai) (em *Configurações* ou *Temas → OpenRouter*), dá para:

- **Duelar contra um LLM.** O modelo de texto padrão é `google/gemini-2.5-flash` e pode ser trocado.
- **Gerar temas.** Descreva o estilo e o gerador faz duas chamadas a um modelo de imagem (padrão `google/gemini-2.5-flash-image`): uma para a folha do ambiente (4×2 blocos de 64 px) e outra para a do Neko (4×8 quadros de 32 px, com 24 poses). Também é possível baixar os guias, copiar os prompts e gerar as folhas em outra ferramenta.

A chave fica guardada só no navegador e é enviada diretamente à OpenRouter; o custo das chamadas sai da sua conta lá.

## Desenvolvimento

O projeto é JavaScript puro (módulos ES), sem dependências em tempo de execução. O [Vite](https://vite.dev) faz o servidor local e o build. Requer Node.js 20.19 ou mais recente.

```bash
npm install
npm run dev     # servidor local com recarga automática
npm run build   # gera docs/ (versão web) e docs/nekoban-offline.html
```

Também há `npm run build:web` e `npm run build:offline` para gerar só uma das versões. A pasta `docs/` é gerada pelo build e fica versionada para o GitHub Pages: rode `npm run build` antes de publicar mudanças.

O código em `src/` foi reconstruído a partir do build da versão publicada. O catálogo de fases (`public/catalog/`) é um arquivo de dados pronto: os scripts que o geraram não fazem parte deste repositório.

### Estrutura

```
src/
├── main.js            entrada: monta o app e abre a tela inicial
├── app.js             barra superior, pilha de telas e navegação
├── screens/           telas: início, fases, jogo, editor, temas, recordes, configurações
├── game/              regras do tabuleiro (mover, empurrar, desfazer) e sons
├── render/            renderizador em canvas, efeitos e animação do Neko
├── solver/            solver A* (num Web Worker), análise de deadlocks e dica
├── ai/                cliente OpenRouter, prompts dos temas e jogadores de IA
├── catalog/           carga e consulta do catálogo de fases
├── levels/            formato XSB, pacotes e sequência de fases (Jornada)
├── themes.js          temas prontos e personalizados
├── storage.js         configurações, progresso e recordes no localStorage
└── assets/            folhas de sprites dos temas e guias
scripts/
└── build-offline.mjs  monta a versão de arquivo único
```

## Créditos

- **Fases:** [borgar.net](https://borgar.net), [sourcecode.se](https://www.sourcecode.se) e [Felix Schindler](https://felix-schindler.github.io). Cada fase continua pertencendo a quem a criou.
- **Neko:** sprites do xneko, de Masayuki Koba, versão para X11 do clássico gato de desktop.
- **Solver:** reimplementação em JavaScript da abordagem do Festival, solver de Yaron Shoham, tendo como referência o port [dangarfield/sokoban-solver](https://github.com/dangarfield/sokoban-solver).

## Licença

O código do Nekoban é distribuído sob a [licença MIT](LICENSE). As fases e os sprites do Neko não são cobertos por ela e seguem com seus respectivos autores.

Feito por Claudio Drews.
