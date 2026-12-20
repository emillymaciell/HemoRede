# Verificação da entrega

## Verificado

- Compilação com SDK .NET 10.0.405. API executada com MySQL Community Server 8.4.13 e migrações em bases novas.
- PC-014 por HTTP com 42 A+ disponíveis e mínimo 25. HR-1031 excluída pelo tempo até o uso. Projeção de 39 sem gravação de reserva. Reserva com 42 físicas e 39 disponíveis, despacho com 39 físicas e 39 disponíveis. Conferência parcial com 4 → 6 no destino, repetição sem crédito adicional e baixa justificada da ausente.
- Outra execução concluiu o PC-014 com as três bolsas, 4 → 7 e solicitação atendida. A migração 007 registra data, saldo anterior e saldo posterior na própria transação de conferência. Remessas antigas sem esses campos não recebem valores estimados.
- Cenário independente de 5 → 6, concorrência com apenas um vencedor, cancelamento, reserva expirada, pedido encerrado, mínimo insuficiente, mudança da rota e do mínimo, vencimento em trânsito, chegada atrasada e descarte físico.
- Permissões entre unidades e papéis, diretório público, cadastro sem doação e com histórico, perfil sem dados suficientes, prioridade por déficit, meses de calendário e janela de 12 meses.
- Filtros e pontuação de convites, recusa, pausa de sete dias, alteração e bloqueio após presença. O− em 8 na doação, 8 no descarte e 9 na liberação sem duplicação. Preventiva desabilitada e habilitada. Cobertura B+ em seis dias até o mínimo. PC-021 com separação antes do uso.
- Chromium com sessões separadas e verificações de largura em 390, 1040 e 1440 px nas sete etapas do PC-014 parcial e integral, fluxo de convite até liberação no celular e consulta com CEP. Inspeção visual adicional da abertura, painel e perfil.
- A página do Figma foi inspecionada em dez seções. O inventário identifica 134 quadros e recursos e 666 interações do protótipo.

- Localização simulada com permissão e com recusa. As coordenadas do visitante não apareceram nas URLs. As consultas de incorporação pública do Google retornaram os seis locais. O endereço cadastrado do Hospital do Subúrbio difere do endereço retornado pelo Google. A busca usa o nome do hospital e a cidade.

- Versão MapTiler: executados com .NET 10, MySQL 8.4 e Chromium os fluxos do PC-014 e de Onde doar em 390, 1040 e 1440 px. Confirmados os seis pontos, troca sem recriar o mapa, CEP, rota externa, alternativa sem chave e com falha de rede. A conexão do MapLibre ao estilo foi testada com uma resposta simulada do MapTiler.

- Revisão de 20/12/2026: as duas rodadas de navegador passaram no Chrome com MySQL 8.4 isolado. O diretório foi verificado em 390, 1040 e 1440 px, incluindo a fachada da Pulsa Bahia sem legenda ilustrativa, a alternativa sem chave e a falha de rede simulada. Os roteiros também confirmaram as conferências parcial e integral do PC-014 e, no celular, o fluxo de convite até liberação.

## Pendente de validação

- Carregamento do mapa de ruas com uma chave MapTiler válida e restrita ao ambiente real. O teste automatizado usa apenas uma resposta de estilo simulada.

- Comparação visual individual de cada estado em aparelhos reais, navegadores diferentes do Chromium e tecnologias assistivas. O inventário de interações do Figma não é uma contagem de testes executados.
- Precisão geográfica e confirmação externa dos horários do diretório. O link de rota é externo, sem integração com a Maps Embed API.
- Escala de produção, múltiplas instâncias e avaliação para tratamento de dados reais ficam fora do cenário acadêmico.
