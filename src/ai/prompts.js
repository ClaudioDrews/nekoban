/**
 * Prompts used to generate theme sprite sheets with an image model.
 */
export const TILES_PROMPT = `Você é um designer de sprites para um jogo de empurrar caixas (Nekoban).

Tarefa: crie uma SPRITESHEET (folha de sprites) para o AMBIENTE do tema pedido pelo usuário, usando EXATAMENTE o layout da imagem de referência enviada.

REGRAS OBRIGATÓRIAS:
1. A imagem final deve ser um grid de 4 colunas x 2 linhas (8 tiles) do mesmo tamanho da referência.
2. A ordem dos tiles é IMUTÁVEL e deve ser:
   - tile 0 (linha 1, coluna 1): PISO VAZIO / chão liso, vista de cima
   - tile 1 (linha 1, coluna 2): PAREDE / parede sólida
   - tile 2 (linha 1, coluna 3): ALVO / quadrado marcado no chão (onde a caixa deve chegar)
   - tile 3 (linha 1, coluna 4): CAIXA / caixa solta
   - tile 4 (linha 2, coluna 1): CAIXA SOBRE O ALVO
   - tile 5 (linha 2, coluna 2): NEKO / o gato visto de cima, parado
   - tile 6 (linha 2, coluna 3): NEKO SOBRE O ALVO
   - tile 7 (linha 2, coluna 4): PAREDE VARIANTE / detalhe decorativo de parede
3. Todos os tiles devem ter o MESMO estilo visual, a MESMA escala e a MESMA perspectiva (top-down / vista de cima).
4. Fundo totalmente opaco em todos os tiles, sem transparência, sem texto, sem números, sem bordas.
5. Sem margem entre os tiles: o grid preenche a imagem inteira.
6. Mantenha o contraste entre piso, parede, alvo, caixa e gato bem claro.
7. O gato dos tiles 5 e 6 é apenas uma referência de cor: a folha do personagem é gerada separadamente.

DESCRIÇÃO DO TEMA PEDIDO PELO USUÁRIO:
`;

export const NEKO_PROMPT = `Você é um designer de sprites para um jogo de empurrar caixas (Nekoban).

Tarefa: crie uma SPRITESHEET DE PERSONAGEM para o tema pedido pelo usuário, usando EXATAMENTE o layout da imagem de referência enviada.

REGRAS OBRIGATÓRIAS:
1. A imagem final deve ser um grid de 4 colunas x 8 linhas (32 células) do mesmo tamanho da referência.
2. O personagem é o NEKO, um gato. Todas as células mostram o MESMO gato, no MESMO estilo e na MESMA escala, com a mesma pelagem e as mesmas cores do tema pedido.
3. A ordem das células é IMUTÁVEL e deve ser:
   - linha 1: (1) sentado, olhando para a câmera; (2) levantando a pata para lavar o rosto; (3) se coçando, pata na cabeça; (4) se coçando, outra pata
   - linha 2: (1) bocejando, boca aberta; (2) dormindo, deitado com "Zzz"; (3) dormindo, "Zzz" maior; (4) alerta, em pé com as orelhas em pé
   - linha 3: (1) e (2) andando para CIMA, visto de trás, patas alternando; (3) e (4) andando para BAIXO, de frente, patas alternando
   - linha 4: (1) e (2) andando para a ESQUERDA, de perfil; (3) e (4) andando para a DIREITA, de perfil
   - linha 5 e linha 6: podem repetir poses de caminhada
   - linha 7: (1) e (2) arranhando a parede para CIMA; (3) e (4) arranhando para BAIXO
   - linha 8: (1) e (2) arranhando a parede para a ESQUERDA; (3) e (4) arranhando para a DIREITA
4. Cada célula tem o MESMO tamanho e o gato ocupa o centro da célula, com o mesmo tamanho em todas elas.
5. Fundo TRANSPARENTE nas células (o gato é recortado), sem texto, sem números, sem bordas, sem sombra.
6. A pelagem deve ter o mesmo estilo do tema pedido (por exemplo: neon = gato ciano com contorno azul-escuro; espaço = gato verde de traje espacial).
7. Sem margem entre as células: o grid preenche a imagem inteira.

DESCRIÇÃO DO TEMA PEDIDO PELO USUÁRIO:
`;
