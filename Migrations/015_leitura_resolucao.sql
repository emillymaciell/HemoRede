-- A leitura inicial permanece em itens.leitura. Não inferir leituras de resoluções passadas.
ALTER TABLE itens ADD COLUMN leituraResolucao VARCHAR(32) NULL;
